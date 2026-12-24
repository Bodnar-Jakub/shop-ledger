import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { byId, CATEGORIES, ITEMS } from '../src/sim/catalog'
import { ONLY } from '../src/sim/classes'
import { FOLK } from '../src/sim/folk'
import { STALL_SPOTS, stallRect, RIVAL_COUNTER, RIVAL_FRONT, START, type Point } from '../src/sim/layout'
import { marketPrice, wholesalePrice } from '../src/sim/market'
import { colliders } from '../src/sim/paths'
import { buyoutPrice, knock, loyal, pulls, rivalOpen, theirPrice, theySell } from '../src/sim/rival'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, tickShop, visitsPerDay } from '../src/sim/shop'
import { DAY, dayOf } from '../src/sim/state'
import type { GameState } from '../src/sim/types'
import { move } from '../src/three/move'
import { targets } from '../src/three/targets'

const until = (s: GameState, day: number) => { while (dayOf(s.tick) < day) { s.gold = Math.max(s.gold, 5000); tickShop(s) } return s }
const open = (seed = 5, day = 9) => until(newShop(seed), day)
const nights = (s: GameState, n: number) => until(s, dayOf(s.tick) + n)
const markup = (s: GameState, percent: number) => { for (const category of CATEGORIES) applyShop(s, { type: 'setMarkup', category, percent }) }

test('the first week belongs to you: no rival, nobody lost, and stalls from day 3', () => {
  const s = newShop(5)
  expect(s.world!.rival.stalls).toEqual([])
  until(s, 7)
  expect(rivalOpen(s)).toBe(false)
  expect(loyal(s)).toBe(1)
  expect(s.world!.rival.stalls.length).toBe(3)
  expect(s.log.some(l => l.text.includes('Someone is painting a sign'))).toBe(true)
  expect(applyShop(s, { type: 'readPrices' }).ok).toBe(false)
  expect(applyShop(s, { type: 'buyOut' }).ok).toBe(false)
  expect(targets(s).some(t => t.id === 'rival')).toBe(false)
  until(s, 8)
  expect(rivalOpen(s)).toBe(true)
  expect(targets(s).some(t => t.id === 'rival')).toBe(true)
})
test('they sell plain goods only, at the prices on their tags', () => {
  const s = open()
  for (const i of ITEMS) {
    if (ONLY[i.id] || i.basePrice > 110) expect(theirPrice(s, i.id)).toBeUndefined()
    else expect(theirPrice(s, i.id)! / marketPrice(s, i.id)).toBeGreaterThan(0.6)
  }
})
test('lower prices keep people with you, higher prices send them away', () => {
  const dear = open(5), cheap = structuredClone(dear)
  markup(dear, 25); markup(cheap, -8)
  nights(dear, 14); nights(cheap, 14)
  expect(dear.world!.rival.won.length).toBeGreaterThan(cheap.world!.rival.won.length + 5)
  expect(visitsPerDay(dear)).toBeLessThan(visitsPerDay({ ...dear, world: { ...dear.world!, rival: { ...dear.world!.rival, won: [] } } }))
  // They come back once prices do, no more than three a day.
  const most = dear.world!.rival.won.length
  markup(dear, -10)
  nights(dear, 1)
  expect(most - dear.world!.rival.won.length).toBeLessThanOrEqual(3)
  nights(dear, 9)
  expect(dear.world!.rival.won.length).toBeLessThan(most)
})
test('full shelves, goods for their class and a good memory of you all pull people back', () => {
  const s = open(), name = FOLK.find(n => pulls(s, n).goods > 0)!
  const before = pulls(s, name)
  s.world!.folk[name] = { visits: 5, bought: 4, talks: 0, regard: 4, last: 8 }
  expect(pulls(s, name).liking).toBeLessThan(before.liking)
  s.world!.shelves = [CATEGORIES.map(c => { const item = ITEMS.find(i => i.category === c && !ONLY[i.id])!.id; s.stock[item] = { qty: 20, cost: 20 } as never; return { item, qty: 5 } })]
  expect(pulls(s, name).goods).toBeLessThanOrEqual(0)
})
test('those who shop there never come to you, and say so when they return', () => {
  const s = open(5, 12)
  s.world!.rival.won = FOLK.slice(0, 60)
  const seen = new Set<string>()
  for (let i = 0; i < DAY - 1; i++) { tickShop(s); if (s.tick % DAY) for (const c of s.world!.customers) if (c.t0 > 11 * DAY + 120) seen.add(c.name) }
  for (const n of seen) expect(FOLK.indexOf(n)).toBeGreaterThanOrEqual(60)
  expect(seen.size).toBeGreaterThan(0)
})
test('sales come and go, and they never go below what they can bear', () => {
  const s = open(7, 9)
  markup(s, -30)
  let sales = 0
  for (let d = 0; d < 40; d++) {
    nights(s, 1)
    const { sale, asks, purse, won } = s.world!.rival
    if (sale && sale.from === s.tick) { sales++; expect((sale.until - sale.from) / DAY).toBeLessThanOrEqual(3) }
    for (const c of CATEGORIES) expect(asks[c]).toBeGreaterThan(0.9)
    expect(purse).toBeGreaterThanOrEqual(0)
    expect(new Set(won).size).toBe(won.length)
  }
  expect(sales).toBeGreaterThan(1)
  // Losing the price war leaves them poor, and cheap to buy.
  expect(s.world!.rival.purse).toBeLessThan(600)
  expect(buyoutPrice(s)).toBeLessThan(3600)
})
test('a scout reads the board each morning and keeps chosen prices below theirs, down to your limit', () => {
  const s = open(5, 10)
  expect(applyShop(s, { type: 'setFollow', category: 'food', on: true }).ok).toBe(false)
  s.upgrades.push('scout')
  markup(s, 12)
  nights(s, 1)
  expect(s.world!.rival.seen!.day).toBe(dayOf(s.tick))
  expect(applyShop(s, { type: 'setFollow', category: 'food', on: true }).ok).toBe(true)
  expect(applyShop(s, { type: 'setFollowFloor', percent: -4 }).ok).toBe(true)
  nights(s, 12)
  expect(s.rules.markup.food).toBeGreaterThanOrEqual(-4)
  expect(s.rules.markup.food).toBeLessThan(5)
  expect(s.rules.markup.weapons).toBe(12)
  // Your own markup returns.
  applyShop(s, { type: 'setFollow', category: 'food', on: false })
  expect(s.rules.markup.food).toBe(12)
})
test('buying them out brings everyone back and pays every night', () => {
  const s = open(5, 14)
  s.world!.rival.won = FOLK.slice(0, 10)
  s.upgrades.push('scout')
  applyShop(s, { type: 'setFollow', category: 'food', on: true })
  const price = buyoutPrice(s)
  s.gold = price - 1
  expect(applyShop(s, { type: 'buyOut' }).ok).toBe(false)
  s.gold = price + 5000
  expect(applyShop(s, { type: 'buyOut' }).ok).toBe(true)
  expect(s.gold).toBe(5000)
  expect(loyal(s)).toBe(1)
  expect(s.rules.markup.food).toBe(5)
  nights(s, 3)
  expect(rivalOpen(s)).toBe(false)
  expect(s.world!.rival.won).toEqual([])
  expect(s.ledger.filter(e => e.cause.kind === 'branch').length + s.totals.filter(t => t.kind === 'branch').reduce((a, t) => a + t.count, 0)).toBe(3)
  expect(s.world!.feats.buyout).toBeDefined()
  expect(applyShop(s, { type: 'buyOut' }).ok).toBe(false)
})
test('stalls sell below what suppliers ask, once, and deliver to the yard', () => {
  const s = open(5, 5), b = s.world!.rival.stalls[0], had = s.stock[b.item]?.qty ?? 0, { left, price } = b
  expect(price).toBeLessThan(wholesalePrice(s, b.item) || 2)
  expect(applyShop(s, { type: 'buyStall', stall: 0, qty: left + 1 }).ok).toBe(false)
  expect(applyShop(s, { type: 'buyStall', stall: 9, qty: 1 }).ok).toBe(false)
  const gold = s.gold
  expect(applyShop(s, { type: 'buyStall', stall: 0, qty: left }).ok).toBe(true)
  expect(s.gold).toBe(gold - left * price)
  expect(applyShop(s, { type: 'buyStall', stall: 0, qty: 1 }).ok).toBe(false)
  for (let i = 0; i < 20; i++) tickShop(s)
  expect(s.stock[b.item]!.qty).toBeGreaterThanOrEqual(Math.min(had + left, left))
  expect(byId(b.item)).toBeDefined()
})
test('nothing you do changes their luck, and the same game goes the same way', () => {
  const run = (hike: boolean) => { const s = open(9, 9); if (hike) markup(s, 20); nights(s, 6); return s }
  const a = run(false), b = run(true)
  expect(a.world!.rival.stalls.map(x => x.item)).toEqual(b.world!.rival.stalls.map(x => x.item))
  expect(serialize(run(false))).toBe(serialize(a))
})
test('older saves gain a rival who opens a few days later, and damaged ones are refused', () => {
  const { s } = solo(3, 20, { haggles: true })
  const old = JSON.parse(serialize(s))
  delete old.world.rival
  const r = deserialize(JSON.stringify(old))
  if (!r.ok) throw new Error(r.error)
  expect(rivalOpen(r.state)).toBe(false)
  expect(r.state.world!.rival.opens).toBe(dayOf(s.tick) + 3)
  until(r.state, r.state.world!.rival.opens)
  expect(rivalOpen(r.state)).toBe(true)
  expect(deserialize(serialize(r.state)).ok).toBe(true)
  for (const spoil of [{ won: ['Nobody'] }, { purse: 'x' }, { tags: { bread: null } }, { stalls: [{ item: 'x', price: 1, left: 1 }] }, { sale: 5 }, { follow: ['hats'] }]) {
    const bad = JSON.parse(serialize(r.state))
    Object.assign(bad.world.rival, spoil)
    expect(deserialize(JSON.stringify(bad)).ok, JSON.stringify(spoil)).toBe(false)
  }
})
test('you can walk from the counter to every stall and to Silas, and never through him', () => {
  const s = open(), all = colliders(s)
  let at: Point = [-2, 8.6]
  const go = (x: number, z: number) => { for (let i = 0; i < 400 && Math.hypot(x - at[0], z - at[1]) > 0.1; i++) at = move(at, Math.max(-0.1, Math.min(0.1, x - at[0])), Math.max(-0.1, Math.min(0.1, z - at[1])), all) }
  for (const [x] of STALL_SPOTS) { go(x, 8.6); expect(at[0]).toBeCloseTo(x, 0); go(x, 9.3); expect(stallRect(0).z0 - at[1]).toBeLessThan(0.6) }
  go((RIVAL_FRONT[0] + RIVAL_FRONT[1]) / 2, 8.6)
  go((RIVAL_FRONT[0] + RIVAL_FRONT[1]) / 2, 3)
  expect(at[1]).toBeGreaterThan(RIVAL_COUNTER.z1)
  go(40, 8.6)
  expect(at[0]).toBeLessThan(29.5)
  expect(START[0]).toBeLessThan(9)
})
test('people accept a little less for what is cheaper next door, and only then', () => {
  const s = open(5, 20), there = theirPrice(s, 'iron_sword')!
  expect(knock(s, 'iron_sword', there)).toBe(0)
  expect(knock(s, 'iron_sword', there + 5)).toBeGreaterThan(0)
  expect(knock(s, 'iron_sword', there * 9)).toBe(0.05)
  expect(theySell('runeblade')).toBe(false)
  expect(knock(s, 'runeblade', 9999)).toBe(0)
})
