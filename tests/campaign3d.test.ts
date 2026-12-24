import { expect, test } from 'vitest'
import { rich, solo } from '../src/bots/solo'
import { goalsOf, nextPayment } from '../src/sim/campaign'
import { byId } from '../src/sim/catalog'
import { netByDay } from '../src/sim/reports'
import { deserialize, serialize } from '../src/sim/save'
import { ALL_UPGRADES, applyShop, FIRST_GOALS, LATE_UPGRADES, newShop, SHOP_GOALS, tickShop, visitsPerDay } from '../src/sim/shop'
import { DAY, dayOf } from '../src/sim/state'

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const FAR = { haggles: true, slow: 5, hires: true, feeds: true, deals: true, hero: true, far: true }
const games = Array.from({ length: 6 }, (_, i) => { const when: number[] = []; const g = solo(800 + i, 100, FAR, s => { while (when.length < s.campaign.milestone) when.push(dayOf(s.tick)) }); return { ...g, when } })

test('the campaign takes 60 to 90 days, and every step comes at a steady pace', () => {
  for (const g of games) expect(g.s.campaign.mode).toBe('endless')
  const day = (n: number) => median(games.map(g => g.when[n]))
  expect(day(4)).toBeGreaterThanOrEqual(60)
  expect(day(4)).toBeLessThanOrEqual(90)
  expect(day(0)).toBeLessThanOrEqual(26)
  for (let i = 1; i < 5; i++) expect(day(i) - day(i - 1)).toBeLessThanOrEqual(22)
})
test('a shop left to its helpers keeps earning, and earns less than one you work in', () => {
  const alone = games.map(({ s: worked }) => {
    const s = structuredClone(worked), w = s.world!, before = netByDay(s).slice(-11, -1).reduce((a, d) => a + d.net, 0) / 10
    for (const id of ['training', 'orderbook', 'tools', 'beds', 'loft', 'bunks', 'hall']) applyShop(s, { type: 'upgrade', id })
    while (w.helpers.length < Math.min(w.slots, 6) && w.candidates.length) applyShop(s, { type: 'hire', id: w.candidates[0].id })
    w.helpers.forEach((h, i) => applyShop(s, { type: 'setJob', helper: h.id, job: i % 3 === 1 ? 'counter' : 'carry' }))
    if (w.hands) applyShop(s, { type: 'stow' })
    for (const item of rich(s, w.shelves.length * 6)) applyShop(s, { type: 'setRestock', item, target: byId(item).basePrice < 40 ? 8 : 4, maxPrice: byId(item).basePrice })
    const from = s.tick, day = dayOf(from)
    while (s.tick < from + 15 * DAY) tickShop(s)
    expect(s.campaign.mode).toBe('endless')
    return netByDay(s).filter(d => d.day > day + 2 && d.day < day + 15).reduce((a, d) => a + d.net, 0) / 12 / before
  })
  expect(median(alone)).toBeGreaterThan(0.3)
  expect(median(alone)).toBeLessThan(0.95)
}, 60_000)
test('late upgrades wait for their milestone', () => {
  const s = newShop(1)
  s.gold = 1e6
  for (const u of LATE_UPGRADES) { if (u.after) continue; expect(applyShop(s, { type: 'upgrade', id: u.id }).ok, u.id).toBe(false) }
  const before = visitsPerDay(s)
  expect(applyShop(s, { type: 'payDebt', amount: SHOP_GOALS[0] })).toEqual({ ok: true })
  expect(s.campaign.milestone).toBe(1)
  expect(applyShop(s, { type: 'upgrade', id: 'lamps' })).toEqual({ ok: true })
  expect(visitsPerDay(s)).toBeGreaterThan(before * 1.4)
  expect(applyShop(s, { type: 'upgrade', id: 'coach' }).ok).toBe(false)
  while (s.campaign.mode === 'campaign') applyShop(s, { type: 'payDebt', amount: nextPayment(s) })
  for (let pass = 0; pass < 4; pass++) for (const u of ALL_UPGRADES) applyShop(s, { type: 'upgrade', id: u.id })
  expect(s.upgrades.length).toBe(ALL_UPGRADES.length)
  expect(s.campaign.milestone).toBe(goalsOf(s).length)
})
test('a save on the old debt schedule keeps what was paid, and is never asked for more', () => {
  const load = (paid: number, milestone: number) => {
    const s = newShop(3) as any
    delete s.campaign.goals
    Object.assign(s.campaign, { debtLeft: 66_500 - paid, milestone })
    s.contacts = milestone
    const r = deserialize(serialize(s))
    if (!r.ok) throw new Error(r.error)
    const again = deserialize(serialize(r.state))
    expect(again.ok && serialize(again.state)).toBe(serialize(r.state))
    return r.state
  }
  const total = FIRST_GOALS.reduce((a, b) => a + b, 0)
  const fresh = load(0, 0)
  expect([fresh.campaign.debtLeft, fresh.campaign.milestone]).toEqual([total, 0])
  const some = load(1200, 1)
  expect([some.campaign.debtLeft, some.campaign.milestone, nextPayment(some)]).toEqual([total - 1200, 1, 900])
  const more = load(4500, 2)
  expect([more.campaign.debtLeft, more.campaign.milestone, more.contacts]).toEqual([total - 4500, 2, 2])
  const nearly = load(3000, 1)
  expect([nearly.campaign.milestone, nearly.contacts]).toEqual([2, 2])
  expect(load(60_000, 4).campaign.mode).toBe('endless')
})
test('a damaged debt schedule is refused', () => {
  for (const goals of [null, [], [5], ['x', 1, 2, 3, 4], [1, 2, 3, 4, -5]]) { const d = JSON.parse(serialize(newShop(3))); d.campaign.goals = goals; expect(deserialize(JSON.stringify(d)).ok, JSON.stringify(goals)).toBe(false) }
  for (const f of [(c: any) => { c.debtLeft = null }, (c: any) => { c.milestone = 'x' }, (c: any) => { c.milestone = 9 }]) { const d = JSON.parse(serialize(newShop(3))); f(d.campaign); expect(deserialize(JSON.stringify(d)).ok).toBe(false) }
})
