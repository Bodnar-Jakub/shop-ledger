import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { award, FEATS, standings } from '../src/sim/feats'
import { post } from '../src/sim/ledger'
import { deserialize, serialize } from '../src/sim/save'
import { newShop, willing } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { tint } from '../src/ui/format'

const got = (s: ReturnType<typeof newShop>) => Object.keys(s.world!.feats)
const FAR = { haggles: true, slow: 5, hires: true, feeds: true, deals: true, hero: true, far: true }

test('achievements have their own ids, names and reachable goals', () => {
  expect(new Set(FEATS.map(f => f.id)).size).toBe(FEATS.length)
  expect(new Set(FEATS.map(f => f.name)).size).toBe(FEATS.length)
  for (const f of FEATS) expect(f.goal, f.id).toBeGreaterThan(0)
})
test('a new shop has none, and one is earned once and kept', () => {
  const s = newShop(3)
  award(s)
  expect(got(s)).toEqual([])
  s.gold = 1000
  award(s)
  expect(got(s)).toEqual(['gold1'])
  expect(s.log.at(-1)).toMatchObject({ tone: 'good', text: 'Achievement: A full purse' })
  const lines = s.log.length
  s.gold = 5
  s.tick += DAY
  award(s)
  expect(got(s)).toEqual(['gold1'])
  expect(s.log.length).toBe(lines)
  expect(standings(s).find(x => x.feat.id === 'gold1')).toMatchObject({ day: 1, now: 5 })
})
test('sales still count after the ledger is folded into daily totals', () => {
  const s = newShop(3)
  for (let i = 0; i < 99; i++) post(s, 5, { kind: 'sale', item: 'bread', note: '' })
  s.totals.push({ day: 1, kind: 'sale', item: 'cheese', amount: 5, cogs: 1, count: 1 })
  award(s)
  expect(got(s)).toContain('core-trade-1')
  expect(standings(s).find(x => x.feat.id === 'kinds1')!.now).toBe(2)
})
test('they are earned while playing, and come at a steady pace', () => {
  const when: number[] = []
  const { s } = solo(801, 90, FAR, x => { while (when.length < got(x).length) when.push(x.tick / DAY) })
  expect(when.filter(d => d <= 3).length).toBeGreaterThanOrEqual(1)
  expect(when.filter(d => d <= 20).length).toBeGreaterThanOrEqual(5)
  expect(when.length).toBeGreaterThanOrEqual(22)
  // Playing on without the workshop leaves some to hunt for.
  expect(when.length).toBeLessThan(FEATS.length)
  const again = deserialize(serialize(s))
  expect(again.ok && serialize(again.state)).toBe(serialize(s))
}, 30_000)
test('an older save is given what it had done, quietly, and a damaged list is refused', () => {
  const { s } = solo(5, 15, { haggles: true })
  const old = JSON.parse(serialize(s))
  delete old.world.trials; delete old.world.stars
  old.world.feats = { sales1: 4, gold1: 9 }
  Object.assign(old.champions, [{ id: 'c1', name: 'Mira', level: 3, wins: 2, status: 'ready', until: 0, gear: [], gearCost: [] }])
  const r = deserialize(JSON.stringify(old))
  if (!r.ok) throw new Error(r.error)
  expect(got(r.state)).toEqual(expect.arrayContaining(['gold1', 'core-trade-1', 'core-cellar-1']))
  expect(got(r.state)).not.toContain('sales1')
  expect(r.state.world!.trials).toMatchObject({ won: 8, today: { whole: false } })
  expect(r.state.log.length).toBe(s.log.length)
  for (const feats of [[], null, { gold1: 'x' }]) expect(deserialize(JSON.stringify({ ...old, world: { ...old.world, feats } })).ok).toBe(false)
})
test('few find the first prices too high, and prices matter more later', () => {
  let came = 0, dear = 0
  for (let k = 1; k <= 60; k++) { const { s } = solo(k, 2, { haggles: true, slow: 5 }); came += s.lastStats.visitors; dear += s.lastStats.tooDear }
  expect(dear / came).toBeLessThan(0.08)
  const refuse = (day: number, price: number) => { const s = newShop(9); s.tick = (day - 1) * DAY; let n = 0; for (let i = 0; i < 4000; i++) if (willing(s) < price) n++; return n / 4000 }
  expect(refuse(1, 1.05)).toBeLessThan(0.1)
  expect(refuse(30, 1.05)).toBeGreaterThan(refuse(1, 1.05) * 2)
  expect(refuse(30, 1.05)).toBeLessThan(0.25)
  // Charging far too much still drives them away, even at the start.
  expect(refuse(1, 1.5)).toBeGreaterThan(0.9)
})
test('green is good and red is bad, whichever way a number runs', () => {
  expect([tint(5, 5, 1), tint(3, 5, 1), tint(1, 5, 1)]).toEqual(['pos', '', 'neg'])
  expect([tint(1, 1, 5), tint(3, 1, 5), tint(5, 1, 5)]).toEqual(['pos', '', 'neg'])
})
