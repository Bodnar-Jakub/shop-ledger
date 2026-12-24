import { expect, test } from 'vitest'
import { ITEMS } from '../src/sim/catalog'
import { championAt, forecast } from '../src/sim/champion'
import { type Opportunity, spawn } from '../src/sim/opportunities'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, sellsToYou, type ShopCommand, tickShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock, units } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { incoming, inStore, onShelves } from '../src/sim/world'

const w = (s: GameState) => s.world!
const run = (s: GameState, n: number, each?: () => void) => { for (let i = 0; i < n; i++) { tickShop(s); each?.() } }
const ok = (s: GameState, c: ShopCommand) => expect(applyShop(s, c)).toEqual({ ok: true })
const no = (s: GameState, c: ShopCommand) => { const before = JSON.stringify(s); expect(applyShop(s, c).ok, JSON.stringify(c)).toBe(false); expect(JSON.stringify(s)).toBe(before) }
const check = (s: GameState) => { for (const i of ITEMS) expect(inStore(s, i.id), i.id).toBeGreaterThanOrEqual(0) }
function shop(seed: number, ...upgrades: string[]): GameState {
  const s = newShop(seed)
  s.gold = 50_000
  s.shop.capacity = 600
  for (const id of upgrades) ok(s, { type: 'upgrade', id })
  return s
}
const deal = <K extends 'lot' | 'order' | 'swing' | 'appraise'>(s: GameState, kind: K) => { const o = spawn(s, kind)!; return o as Opportunity & { data: Extract<Opportunity['data'], { kind: K }> } }

test('the start stays quiet: no deals and no champion until you pay for them', () => {
  const s = newShop(1)
  run(s, 5 * DAY)
  expect([s.opportunities.length, s.champions.length, s.missions.length]).toEqual([0, 0, 0])
  s.gold = 5000
  ok(s, { type: 'upgrade', id: 'board' }); ok(s, { type: 'upgrade', id: 'champion' })
  let deals = 0
  const seen = new Set<string>()
  run(s, 5 * DAY, () => { for (const o of s.opportunities) if (!seen.has(o.id)) { seen.add(o.id); deals++ } })
  expect(deals).toBeGreaterThan(7)
  expect(deals).toBeLessThan(24)
  expect(s.opportunities.every(o => ['lot', 'order', 'swing', 'appraise'].includes(o.kind))).toBe(true)
  expect(s.missions.length).toBeGreaterThanOrEqual(3)
})
test('orders ask only for goods you can get', () => {
  const s = shop(2, 'board')
  for (let i = 0; i < 60; i++) { const o = deal(s, 'order'); expect(sellsToYou(s, o.data.item), o.data.item).toBe(true); s.opportunities = [] }
})
test('filling an order takes goods from the shop wherever they are', () => {
  const s = shop(3, 'board')
  const o = deal(s, 'order')
  o.data.item = 'cap'; o.data.qty = 6
  no(s, { type: 'fillOrder', id: o.id })
  addStock(s, 'cap', 5, 9); w(s).shelves[0][0] = { item: 'cap', qty: 4 }
  const gold = s.gold
  ok(s, { type: 'fillOrder', id: o.id })
  expect(s.gold).toBe(gold + o.data.reward)
  expect(s.stock.cap.qty).toBe(2)
  check(s)
})
test('a lot and a cheap shipment arrive in the yard later, and need room', () => {
  const s = shop(4, 'board')
  const lot = deal(s, 'lot'), count = lot.data.contents.reduce((a, l) => a + l.qty, 0), before = units(s), crates = w(s).crates.length
  const cap = s.shop.capacity
  s.shop.capacity = units(s) + count - 1
  no(s, { type: 'bidLot', id: lot.id, amount: lot.data.rival })
  s.shop.capacity = cap
  ok(s, { type: 'bidLot', id: lot.id, amount: lot.data.rival })
  expect([units(s), incoming(s)]).toEqual([before, count])
  let swing = deal(s, 'swing')
  while (swing.data.mode !== 'buy') swing = deal(s, 'swing')
  ok(s, { type: 'takeSwing', id: swing.id, qty: 1 })
  run(s, 100)
  expect(incoming(s)).toBe(0)
  expect(w(s).crates.length).toBeGreaterThan(crates)
  check(s)
})
test('the champion takes gear off the shelf, walks out, and brings loot to the yard', () => {
  let wins = 0, losses = 0
  for (let seed = 0; seed < 30; seed++) {
    const s = shop(seed, 'champion')
    const c = s.champions[0]
    w(s).shelves[0][0] = { item: 'dagger', qty: 3 }; w(s).crates = w(s).crates.filter(x => x.item !== 'dagger')
    ok(s, { type: 'equip', champion: c.id, item: 'dagger' })
    expect(onShelves(s, 'dagger')).toBe(2)
    check(s)
    const m = s.missions.find(x => !x.options)!
    expect(championAt(s, c).here).toBe(true)
    ok(s, { type: 'sendMission', champion: c.id, mission: m.id })
    expect(championAt(s, c).path.length).toBeGreaterThan(1)
    run(s, 60)
    expect(championAt(s, c).here).toBe(false)
    const crates = new Set(w(s).crates.map(x => x.id)), store = JSON.stringify(ITEMS.map(i => inStore(s, i.id)))
    while (c.status === 'away') tickShop(s)
    expect(championAt(s, c).here).toBe(true)
    const r = s.missionReports.at(-1)!
    const fresh = w(s).crates.filter(x => !crates.has(x.id))
    if (r.success) { wins++; expect(fresh.length).toBeGreaterThan(0) }
    else { losses++; expect(championAt(s, c).limp).toBe(true) }
    expect(JSON.stringify(ITEMS.map(i => inStore(s, i.id)))).toBe(store)
    check(s)
  }
  expect(wins).toBeGreaterThan(2)
  expect(losses).toBeGreaterThan(2)
})
test('the order runner fills orders from stock, and only when switched on', () => {
  const s = shop(5, 'board', 'nook', 'training', 'runner')
  const o = deal(s, 'order')
  o.data.item = 'cap'; o.data.qty = 2; o.endsAt = s.tick + 900
  ok(s, { type: 'setAutoOrders', on: false })
  run(s, 30)
  expect(s.opportunities).toContain(o)
  ok(s, { type: 'setAutoOrders', on: true })
  run(s, 30)
  expect(s.opportunities).not.toContain(o)
  no(shop(5), { type: 'setAutoOrders', on: true })
})
test('standing orders send ready champions, above your chosen chance and keeping gold for bills', () => {
  const s = shop(6, 'champion', 'standing')
  ok(s, { type: 'setAutoSend', chance: 0.05 })
  s.champions[0].level = 8
  run(s, 200)
  expect(s.champions[0].status).toBe('away')
  const poor = shop(6, 'champion', 'standing')
  poor.gold = 22
  ok(poor, { type: 'setAutoSend', chance: 0.05 })
  run(poor, 200)
  expect(poor.champions[0].status).toBe('ready')
  for (const chance of [NaN, 2, -1, 'x'] as never[]) no(s, { type: 'setAutoSend', chance })
  const off = shop(6, 'champion', 'standing')
  ok(off, { type: 'setAutoSend', chance: 0 })
  run(off, 200)
  expect(off.champions[0].status).toBe('ready')
})
test('random play with everything open keeps goods, gold and saves right', () => {
  for (let seed = 0; seed < 8; seed++) {
    let s = shop(seed, 'board', 'champion', 'champion2', 'nook', 'chute', 'training', 'runner', 'supplier1', 'workshop', 'beds')
    s.shop.capacity = 120
    s.tick = 2 * DAY
    ok(s, { type: 'hire', id: w(s).candidates[0].id })
    let r = seed * 31 + 7
    const n = (k: number) => { r = (r * 1103515245 + 12345) & 0x7fffffff; return (r >> 8) % k }
    for (let t = 0; t < 5000; t++) {
      tickShop(s)
      if (t % 20 === 0) { check(s); expect(units(s) + incoming(s)).toBeLessThanOrEqual(s.shop.capacity) }
      if (t % 600 === 0) {
        const copy = deserialize(serialize(s))
        if (!copy.ok) throw new Error(copy.error)
        const a = structuredClone(s)
        run(copy.state, 50); run(a, 50)
        expect(JSON.stringify(copy.state)).toBe(JSON.stringify(a))
        s = JSON.parse(serialize(s))
      }
      if (n(3)) continue
      const o = s.opportunities[n(5)], c = s.champions[n(2)], m = s.missions[n(4)], item = ['dagger', 'cap', 'healing', 'bread', 'iron', 'buckler'][n(6)]
      const all: ShopCommand[] = [
        { type: 'order', item, qty: n(9) }, { type: 'order', item, qty: n(9) }, { type: 'takeCrate', crate: w(s).crates[n(6)]?.id ?? 'x' }, { type: 'takeStore', item }, { type: 'feed' }, { type: 'stow' }, { type: 'shelve', shelf: 0 }, { type: 'serve' },
        { type: 'equip', champion: c.id, item }, { type: 'unequip', champion: c.id, item: c.gear[0] ?? 'x' }, { type: 'chooseMission', mission: m?.id ?? 'x', option: n(2) }, { type: 'sendMission', champion: c.id, mission: m?.id ?? 'x' },
        { type: 'bidLot', id: o?.id ?? 'x', amount: 20 + n(90) }, { type: 'fillOrder', id: o?.id ?? 'x' }, { type: 'takeSwing', id: o?.id ?? 'x', qty: 1 + n(4) }, { type: 'appraise', id: o?.id ?? 'x' }, { type: 'buyFind', id: o?.id ?? 'x' }, { type: 'setFeeding', item: n(2) ? 'bread' : null },
      ]
      applyShop(s, all[n(all.length)])
    }
    expect(s.missionReports.length).toBeGreaterThan(0)
    expect(s.gold).toBe(s.startGold + 50_000 - s.startGold + s.ledger.reduce((a, e) => a + e.amount, 0) + s.totals.reduce((a, e) => a + e.amount, 0))
  }
})
test('damaged champion or deal data is refused', () => {
  const s = shop(7, 'board', 'champion')
  deal(s, 'lot'); deal(s, 'order')
  expect(forecast(s, s.champions[0].id, s.missions[0].id)).not.toBeNull()
  expect(deserialize(serialize(s)).ok).toBe(true)
  const bad: ((x: any) => void)[] = [
    x => { x.champions = [null] }, x => { x.champions = [{}] }, x => { x.champions[0].gear = ['nonsense'] }, x => { x.champions[0].status = 'dance' }, x => { x.champions[0].status = 'away' }, x => { x.missions = [{}] }, x => { x.missions[0].difficulty = null },
    x => { x.opportunities = [null] }, x => { x.opportunities[0].data = null }, x => { x.opportunities[0].data.contents = [{ item: 'nonsense', qty: 1 }] }, x => { x.opportunities[1].data.item = 'nonsense' },
  ]
  for (const f of bad) { const d = JSON.parse(serialize(s)); f(d); expect(deserialize(JSON.stringify(d)).ok, String(f)).toBe(false) }
})
