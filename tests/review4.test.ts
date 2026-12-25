import { expect, test } from 'vitest'
import { REST_SPOTS } from '../src/sim/layout'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, tickShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { heard, listen } from '../src/ui/heard'

function shop(slots: number, ...ids: string[]): GameState {
  const s = newShop(7)
  s.gold = 50_000; s.shop.capacity = 600
  for (const id of ['nook', 'supplier1', 'workshop', 'golems', 'training', 'tools', ...ids]) applyShop(s, { type: 'upgrade', id })
  s.world!.slots = slots
  return s
}
test('a shop full of golems gives each a name and still loads', () => {
  const s = shop(10)
  s.upgrades.push('plinth2', 'plinth3', 'embers')
  for (let i = 0; i < 4; i++) expect(applyShop(s, { type: 'buildGolem', body: 'porter' })).toEqual({ ok: true })
  for (const h of s.world!.helpers) expect(typeof h.name).toBe('string')
  expect(new Set(s.world!.helpers.map(h => h.name)).size).toBe(4)
  expect(deserialize(serialize(s)).ok).toBe(true)
})
test('a busy golem holds still for whoever comes to mend it', () => {
  const s = shop(2)
  applyShop(s, { type: 'buildGolem', body: 'porter' })
  applyShop(s, { type: 'hire', id: s.world!.candidates[0].id })
  const [g, h] = s.world!.helpers
  h.error = 0
  applyShop(s, { type: 'setJob', helper: h.id, job: 'repair' })
  addStock(s, 'coal', 300, 7)
  let tries = 0, before = false, most = 0
  for (let i = 0; i < 20 * DAY; i++) {
    if (i % 100 === 0) { s.gold = 50_000; s.campaign.warningDays = 0; }
    if (!s.world!.crates.length) { addStock(s, 'cap', 5, 10); s.world!.crates.push({ id: `t${i}`, item: 'cap', qty: 5, x: 6.8, z: -9 }) }
    tickShop(s)
    const on = h.task?.do === 'repair'
    if (on && !before) tries++
    before = on
    most = Math.max(most, g.wear)
  }
  const mends = s.ledger.filter(e => e.cause.kind === 'repair').length
  expect(mends).toBeGreaterThan(2)
  expect(tries).toBeLessThanOrEqual(mends * 2 + 1)
  expect(most).toBeLessThan(56)
})
test('a snack in the night does not sound like breakage', () => {
  const s = newShop(3), before = listen(s)
  s.ledger.push({ tick: 0, amount: 0, cause: { kind: 'broken', item: 'bread', qty: 1, cogs: 3, note: 'Pib ate Bread' } })
  expect(heard(before, listen(s))).toEqual([])
  s.ledger.push({ tick: 0, amount: 0, cause: { kind: 'broken', item: 'cap', qty: 1, cogs: 3, note: 'Pib broke Leather cap' } })
  expect(heard(before, listen(s))).toEqual(['breakage'])
})
test('damaged goods in a save are refused with a message, not a crash', () => {
  for (const f of [(w: any) => w.crates.push(null), (w: any) => w.crates.push({ id: 'x', item: 'cap', qty: 1 }), (w: any) => w.customers.push(null), (w: any) => { w.shelves[0] = null }]) {
    const d = JSON.parse(serialize(newShop(3)))
    f(d.world)
    expect(deserialize(JSON.stringify(d)).ok).toBe(false)
  }
})
test('ten helpers have ten places to rest', () => expect(new Set(REST_SPOTS.map(String)).size).toBe(10))
