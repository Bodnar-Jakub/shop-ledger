import { expect, test } from 'vitest'
import { appetite } from '../src/sim/cellar'
import { sell } from '../src/sim/customers'
import { stallRoom } from '../src/sim/night'
import { applyRelics, luckOf, marksNeeded, misfortune, openCase, relicCraft, relicFed, relicGives, relicMission, RELICS, relicsDaily } from '../src/sim/relics'
import { netByDay, profitBy } from '../src/sim/reports'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, newShop, tickShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'

/** A shop with these on show, in this order. An empty text is a free place. */
function shop(...ids: (string | [string, number])[]): GameState {
  const s = newShop(3), r = s.world!.relics
  s.campaign.milestone = 3; s.gold = 5000; s.shop.capacity = 99_999
  openCase(s)
  r.owned = {}; r.fresh = []
  r.places = ids.map(x => { const [id, n] = Array.isArray(x) ? x : [x, 1]; if (id) r.owned[id] = n; return { id: id || null, day: 0 } })
  while (r.places.length < 2) r.places.push({ id: 'whistle', day: 0 }), (r.owned.whistle ??= 1)
  for (const i of ['iron_sword', 'bread', 'iron', 'healing', 'cap', 'plate']) addStock(s, i, 999, 1)
  return s
}
interface Opt { item?: string; qty?: number; total?: number; clerk?: string; kind?: string; exact?: boolean }
/** Sells one thing, and says what the relics added. */
function sale(s: GameState, { item = 'plate', qty = 1, total = 1000, clerk, kind = 'sale', exact = false }: Opt = {}): number {
  const n = s.ledger.length
  sell(s, item, qty, total, { kind, note: '', ...(clerk ? { clerk } : {}) }, exact)
  return s.ledger.slice(n).filter(e => e.cause.kind === 'relic').reduce((a, e) => a + e.amount, 0)
}

test('there are 41 different ones, and their texts can be read at every level', () => {
  expect([RELICS.length, new Set(RELICS.map(r => r.id)).size, new Set(RELICS.map(r => r.name)).size]).toEqual([41, 41, 41])
  for (const r of RELICS) for (const x of r.by) expect(r.text(x)).not.toMatch(/NaN|undefined|\.\d{3}/)
})
test('nothing is added before the case opens, nor while it is empty', () => {
  const s = newShop(3); addStock(s, 'plate', 9, 1); expect(sale(s)).toBe(0); expect(s.world!.relics.marks).toBe(0)
  const e = shop('tally'); e.world!.relics.places = [{ id: null, day: 0 }, { id: null, day: 0 }]; expect(sale(e)).toBe(0)
})

// Each in turn: what the first sale after a set-up pays on top of 1,000.
type Row = [id: string, setUp: (s: GameState) => void, o: Opt, by: [number, number, number]]
const nothing = () => {}, W = (s: GameState) => s.world!, R = (s: GameState) => s.world!.relics
const ROWS: Row[] = [
  ['tally', s => { R(s).marks = 9 }, {}, [1050, 1350, 1750]],
  ['heart', s => { R(s).embers = 1 }, { clerk: 'x' }, [200, 300, 400]],
  ['furnace', s => { R(s).marks = 9; R(s).embers = 9 }, { clerk: 'x' }, [250 + 100, 250 + 175, 250 + 275]],
  ['dice', s => { R(s).luck = 100 }, {}, [1750, 2100, 2500]],
  ['moth', nothing, {}, [1000, 1000, 1000]],
  ['banner', s => { R(s).banner = 9e9 }, {}, [80, 120, 160]],
  ['stone', nothing, { item: 'iron_sword' }, [100, 150, 200]],
  ['glove', s => { R(s).row = 50 }, {}, [150, 220, 300]],
  ['whistle', nothing, { clerk: 'x' }, [80, 110, 150]],
  ['horn', nothing, { kind: 'haggle' }, [100, 150, 200]],
  ['crown', s => { s.stock.plate.qty = 1 }, {}, [300, 450, 600]],
  ['mirror', s => { R(s).kind = 'armor'; R(s).same = 40 }, {}, [150, 220, 300]],
  ['wheel', s => { R(s).kind = 'food' }, {}, [70, 100, 140]],
  ['sparrow', nothing, { item: 'bread' }, [250, 400, 600]],
  ['thread', nothing, {}, [220, 330, 450]],
  ['nail', s => { R(s).nail = true }, {}, [150, 220, 300]],
  ['lantern', s => { R(s).carry = 99 }, {}, [300, 450, 600]],
  ['purse', s => { s.gold = 999_999 }, {}, [60, 90, 130]],
  ['bowl', s => { s.gold = 1999 }, {}, [200, 300, 400]],
  ['bill', s => { s.loan = 2500 }, {}, [80, 120, 160]],
  ['skull', s => { W(s).effects = [{ id: 'dread', until: 9e9 }] }, {}, [400, 600, 800]],
  ['patch', s => { W(s).shelves = [['bread', 'cheese', 'dagger', 'cap', 'salve', 'iron', 'oak', 'glass', 'coal', 'twine'].map(item => ({ item, qty: 1 }))] }, {}, [16, 24, 32]],
]
test.each(ROWS)('one on show pays as it says at each level, and nothing without its reason (%#)', (id, setUp, o, by) => {
  by.forEach((want, i) => { const s = shop([id, i + 1]); s.world!.relics.places[1] = { id: null, day: 0 }; setUp(s); expect(sale(s, o)).toBe(want) })
})
test('conditions that are not met pay nothing', () => {
  for (const [id, o] of [['stone', {}], ['whistle', {}], ['horn', {}], ['crown', {}], ['mirror', {}], ['wheel', {}], ['sparrow', {}], ['nail', {}], ['lantern', {}], ['purse', {}], ['bowl', {}], ['bill', {}], ['skull', {}], ['banner', {}], ['patch', {}], ['heart', {}]] as [string, Opt][]) {
    const s = shop(id); s.world!.relics.places[1] = { id: null, day: 0 }; expect([id, sale(s, o)]).toEqual([id, 0])
  }
})
test('things that add marks', () => {
  const marks = (id: string, o: Opt) => [1, 2, 3].map(n => { const s = shop([id, n]); R(s).places[1].id = null; sale(s, o); return R(s).marks })
  expect(marks('scales', { item: 'bread' })).toEqual([4, 5, 7])
  expect(marks('tongue', { kind: 'haggle', exact: true })).toEqual([7, 0, 3])
  expect(marks('tongue', { kind: 'haggle' })).toEqual([1, 1, 1])
  expect(marks('beads', { item: 'bread', qty: 3 })).toEqual([5, 7, 9])
  expect(marks('mask', { kind: 'night' })).toEqual([3, 3, 3])
  expect([1, 2, 3].map(n => { const s = shop([ 'coin', n]); R(s).places[1].id = null; R(s).luck = 100; sale(s); return R(s).marks })).toEqual([4, 5, 7])
  expect([1, 2, 3].map(n => marksNeeded(shop(['drum', n]).world!))).toEqual([8, 7, 6])
  // However they are combined, a ring takes at least five.
  expect(marksNeeded(shop(['drum', 3], ['mimic', 3]).world!)).toBe(5)
})
test('a ring is followed by better sales, and may come twice', () => {
  const s = shop('bell'); R(s).marks = 9; R(s).places[1].id = null; expect([sale(s), sale(s), sale(s), sale(s), sale(s)]).toEqual([250, 150, 150, 150, 0])
  const e = shop('echo'); R(e).places[1].id = null; let twice = 0; for (let i = 0; i < 400; i++) { R(e).marks = 9; if (sale(e) === 500) twice++ }
  expect(twice / 400).toBeGreaterThan(0.17); expect(twice / 400).toBeLessThan(0.33)
})
test('embers come from work, the cellar, lost missions and the morning', () => {
  const got = (id: string, f: (s: GameState) => void) => { const s = shop(id); f(s); return R(s).embers }
  expect([got('brazier', s => relicCraft(s, true)), got('brazier', s => relicCraft(s, false)), got('bone', s => relicFed(s, true)), got('scar', s => relicMission(s, false)), got('scar', s => relicMission(s, true)), got('flint', relicsDaily)]).toEqual([6, 1, 5, 25, 0, 12])
  const s = shop('flint'); for (let i = 0; i < 30; i++) relicsDaily(s); expect(R(s).embers).toBe(60)
})
test('luck: always there, for potions only, or from misfortune until morning', () => {
  expect([luckOf(shop('clover').world), luckOf(shop('moon').world), luckOf(shop('moon').world, 'potions')]).toEqual([4, 0, 8])
  const s = shop('cat'); misfortune(s); relicMission(s, false); relicFed(s, false); relicFed(s, true); expect(luckOf(s.world)).toBe(6)
  for (let i = 0; i < 20; i++) misfortune(s); expect(luckOf(s.world)).toBe(15); relicsDaily(s); expect(luckOf(s.world)).toBe(0)
})
test('feeding, room at the stall, and what one gives that copies another', () => {
  const s = shop('mouth'), plain = shop('tally'); expect([appetite(s) - appetite(plain), stallRoom(shop('mask')) - stallRoom(plain)]).toEqual([1, 5])
  const f = shop('idol'); R(f).places[1].id = null; relicFed(f, true); expect([1, 2, 3, 4, 5, 6, 7].map(() => sale(f))).toEqual([120, 120, 120, 120, 120, 120, 0])
  expect(relicGives(shop('clover', ['mimic', 3]).world, 'clover')).toBe(4 + 9)
  expect(relicGives(shop('mimic', 'clover').world, 'clover')).toBe(4)
  const e = shop('frame', '', ''); expect(sale(e)).toBe(140)
  const n = shop('lantern'); R(n).night = 12; R(n).places[1].id = null; relicsDaily(n); expect(sale(n)).toBe(240); relicsDaily(n); expect(sale(n)).toBe(0)
})
test('what they add is profit, and is booked to the item', () => {
  const s = shop('sparrow'); R(s).places[1].id = null; const before = netByDay(s)[0].net; sale(s, { item: 'bread' }); expect(Math.round(netByDay(s)[0].net - before)).toBe(1249)
  expect(Math.round(profitBy(s, 'item', 1).find(r => r.key === 'bread')!.profit)).toBe(1249); expect(R(s).earned).toEqual({ sparrow: 250 })
})
test('the case opens with the third debt payment, once, and soon holds something', () => {
  const s = newShop(3); s.campaign.milestone = 2; tickShop(s); expect(R(s).open).toBe(false); expect(applyShop(s, { type: 'buyPlace' }).ok).toBe(false)
  s.campaign.milestone = 3; tickShop(s); expect([R(s).open, R(s).places.length, Object.keys(R(s).owned).length]).toEqual([true, 2, 1])
  tickShop(s); expect(Object.keys(R(s).owned).length).toBe(1)
  for (let i = 0; i < 4; i++) relicsDaily(s); expect(Object.values(R(s).owned).reduce((a, b) => a + b, 0)).toBe(1)
  relicsDaily(s); expect(Object.values(R(s).owned).reduce((a, b) => a + b, 0)).toBe(2)
})
test('finds are rare, and no more than one a day', () => {
  let days = 0, n = 0
  for (let seed = 1; seed < 60; seed++) { const s = shop('whistle', ''); R(s).rng = seed * 991; for (let d = 0; d < 20; d++) { const had = Object.values(R(s).owned).reduce((a, b) => a + b, 0); relicsDaily(s); const dawn = Object.values(R(s).owned).reduce((a, b) => a + b, 0); for (let i = 0; i < 4; i++) relicFed(s, true); relicMission(s, true); const now = Object.values(R(s).owned).reduce((a, b) => a + b, 0); expect(now - dawn).toBeLessThan(2); days++; n += now - had } }
  expect(n / days).toBeGreaterThan(0.2); expect(n / days).toBeLessThan(0.36)
})
test('each is as likely as every other, and one at its best is not found again', () => {
  const n: Record<string, number> = {}
  for (let seed = 1; seed <= 4100; seed++) { const s = newShop(seed); s.campaign.milestone = 3; openCase(s); const id = Object.keys(R(s).owned)[0]; n[id] = (n[id] ?? 0) + 1 }
  expect(Object.keys(n).length).toBe(41); expect(Math.min(...Object.values(n))).toBeGreaterThan(60); expect(Math.max(...Object.values(n))).toBeLessThan(145)
  const s = shop('tally'); for (const x of RELICS) R(s).owned[x.id] = 3; R(s).owned.bill = 2
  for (let i = 0; i < 9; i++) relicsDaily(s); expect(R(s).owned.bill).toBe(3); expect(Object.values(R(s).owned).every(x => x === 3)).toBe(true)
})
test('places: filled freely, changed once a day, never the same thing twice', () => {
  const s = shop('tally', ''), put = (place: number, id: string | null) => applyRelics(s, { type: 'showRelic', place, id }).ok; R(s).owned.bell = 1
  expect([put(1, 'tally'), put(1, 'scales'), put(5, 'bell'), put(1, null), put(1, 'bell'), put(1, null)]).toEqual([false, false, false, false, true, false])
  s.tick += DAY; expect([put(1, null), put(1, 'bell'), put(1, null)]).toEqual([true, true, false])
})
test('more places cost gold, and are refused without it', () => {
  const s = shop('tally', ''); s.gold = 9999; const buy = () => applyRelics(s, { type: 'buyPlace' }).ok; expect(buy()).toBe(false)
  s.gold = 167_000; expect([buy(), buy(), buy(), buy(), s.gold, R(s).places.length]).toEqual([true, true, true, false, 0, 5])
})
test('saved as they are, given to older saves, and refused when damaged', () => {
  const s = shop('tally', 'bell'); sale(s); const text = serialize(s), a = deserialize(text); expect(a.ok && serialize(a.state)).toBe(text)
  const x = JSON.parse(text), r = x.world.relics; delete x.world.relics; const old = deserialize(JSON.stringify(x)); expect(old.ok && old.state.world!.relics.open).toBe(false)
  if (old.ok) { tickShop(old.state); expect(old.state.world!.relics.open).toBe(true) }
  for (const bad of [null, {}, { ...r, places: [] }, { ...r, owned: { tally: 4, bell: 1 } }, { ...r, owned: {} }, { ...r, places: [{ id: 'tally', day: 0 }, { id: 'tally', day: 0 }] }, { ...r, marks: 'x' }]) expect(deserialize(JSON.stringify({ ...x, world: { ...x.world, relics: bad } })).ok).toBe(false)
})
