import { expect, test } from 'vitest'
import { apply, newGame, run } from '../src/sim/engine'
import { marketPrice, wholesalePrice } from '../src/sim/market'
import { type Opportunity, refresh, spawn, spawnAny } from '../src/sim/opportunities'
import { addStock, available } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'

test('at least 2 and at most 7 opportunities on every tick', () => {
  for (let seed = 0; seed < 20; seed++) {
    const s = newGame(seed)
    expect(s.opportunities.length).toBeGreaterThanOrEqual(2)
    for (let i = 0; i < 60 * 720; i++) {
      run(s, 1)
      if (s.opportunities.length < 2 || s.opportunities.length > 7) throw new Error(`${s.opportunities.length} open at ${i}`)
      if (s.opportunities.some(o => o.endsAt <= s.tick)) throw new Error('expired one still listed')
    }
  }
})

/** Acts sensibly on one opportunity and returns the profit it made. */
function settle(s: GameState, o: Opportunity): number | null {
  const d = o.data
  if (d.kind === 'haggle') {
    const h = s.haggles.find(x => x.id === d.haggleId)!
    const value = h.side === 'sell' ? wholesalePrice(s, h.item) : marketPrice(s, h.item)
    const gold = s.gold
    apply(s, { type: 'haggleQuality', id: h.id })
    if (s.haggles.includes(h)) apply(s, { type: 'haggleCounter', id: h.id, price: h.offer })
    const r = s.haggleResults.find(x => x.id === h.id)!
    if (!r.price) return null
    return h.side === 'sell' ? s.gold - gold - value : value - (gold - s.gold)
  }
  if (d.kind === 'lot') {
    const worth = d.contents.reduce((a, c) => a + c.qty * marketPrice(s, c.item), 0)
    const gold = s.gold
    apply(s, { type: 'bidLot', id: o.id, amount: d.guide })
    return s.gold === gold ? null : worth - (gold - s.gold)
  }
  if (d.kind === 'order') {
    const value = d.qty * wholesalePrice(s, d.item)
    const missing = d.qty - available(s, d.item)
    if (missing > 0) addStock(s, d.item, missing, wholesalePrice(s, d.item))
    const gold = s.gold
    expect(apply(s, { type: 'fillOrder', id: o.id }).ok).toBe(true)
    return s.gold - gold - value
  }
  if (d.kind === 'swing') {
    if (d.mode === 'sell') addStock(s, d.item, d.max, wholesalePrice(s, d.item))
    const value = d.max * (d.mode === 'sell' ? wholesalePrice(s, d.item) : marketPrice(s, d.item))
    const gold = s.gold
    expect(apply(s, { type: 'takeSwing', id: o.id, qty: d.max }).ok).toBe(true)
    return d.mode === 'sell' ? s.gold - gold - value : value - (gold - s.gold)
  }
  if (d.kind === 'appraise') {
    const gold = s.gold
    expect(apply(s, { type: 'buyFind', id: o.id }).ok).toBe(true)
    return marketPrice(s, d.real) - (gold - s.gold)
  }
  return null
}

test.each(['haggle', 'lot', 'order', 'swing', 'appraise'] as const)('%s estimates are honest', kind => {
  let inside = 0, n = 0, total = 0
  for (let seed = 0; n < 1000 && seed < 6000; seed++) {
    const s = newGame(seed)
    s.gold = 50_000; s.shop.capacity = 2000; s.dealPool = 2
    addStock(s, 'mace', 3, wholesalePrice(s, 'mace'))
    const o = spawn(s, kind)
    if (!o) continue
    const profit = settle(s, o)
    if (profit === null) continue
    n++; total += profit
    if (profit >= o.low && profit <= o.high) inside++
  }
  expect(n).toBe(1000)
  expect(inside / n).toBeGreaterThanOrEqual(0.85)
  expect(total / n).toBeGreaterThan(0)
})

test('expired and unknown opportunities are refused without a charge', () => {
  const s = newGame(5)
  s.gold = 5000
  const all = (['lot', 'order', 'swing', 'appraise'] as const).map(k => spawn(s, k)!)
  for (const o of all) o.endsAt = s.tick
  const before = JSON.stringify(s)
  for (const o of all) for (const c of [
    { type: 'bidLot', id: o.id, amount: 100 }, { type: 'fillOrder', id: o.id },
    { type: 'takeSwing', id: o.id, qty: 1 }, { type: 'appraise', id: o.id }, { type: 'buyFind', id: o.id },
  ] as const) {
    const r = apply(s, c)
    expect(r).toEqual({ ok: false, error: 'That opportunity has ended.' })
  }
  expect(JSON.stringify(s)).toBe(before)
})

test('bids and quantities are checked', () => {
  const s = newGame(6)
  s.gold = 40
  const lot = spawn(s, 'lot')!, swing = spawn(s, 'swing')!
  const before = s.gold
  for (const bad of [NaN, 0, -5, 1.5, 1e9, '' as never]) {
    expect(apply(s, { type: 'bidLot', id: lot.id, amount: bad }).ok).toBe(false)
    expect(apply(s, { type: 'takeSwing', id: swing.id, qty: bad }).ok).toBe(false)
  }
  expect(apply(s, { type: 'bidLot', id: lot.id, amount: 41 }).ok).toBe(false)
  expect(s.gold).toBe(before)
})

test('appraising reveals the grade once, for a fee', () => {
  const s = newGame(7)
  s.gold = 5000
  const o = spawn(s, 'appraise')!
  expect(apply(s, { type: 'appraise', id: o.id }).ok).toBe(true)
  expect(o.data).toMatchObject({ revealed: true })
  expect(s.gold).toBeLessThan(5000)
  expect(apply(s, { type: 'appraise', id: o.id }).ok).toBe(false)
})

test('ignoring everything costs nothing', () => {
  const s = newGame(8)
  run(s, 720 * 10)
  const kinds = new Set(s.ledger.map(e => e.cause.kind))
  for (const k of ['lot', 'order', 'swing', 'swingBuy', 'find', 'appraisal', 'haggleBuy']) expect(kinds.has(k)).toBe(false)
})

test('deals cannot be farmed while paused', () => {
  const s = newGame(9)
  s.gold = 50_000; s.shop.capacity = 400
  const gains: number[] = []
  for (let i = 0; i < 120; i++) {
    s.stock = {} // keep storage free; only the deals matter here
    s.haggles = s.haggles.filter(h => h.side === 'buy')
    refresh(s)
    const o = s.opportunities.find(x => x.kind !== 'champion')!
    gains.push(settle(s, o) ?? 0)
    if (s.opportunities.includes(o)) o.endsAt = s.tick
    s.opportunities = s.opportunities.filter(x => x !== o)
    if (s.opportunities.length < 2) spawnAny(s)
  }
  expect(gains.slice(60).reduce((a, b) => a + b, 0) / 60).toBeLessThan(6)
})

test('even the smallest lot can be put together', () => {
  // Once looped forever when there were too few cheap goods to fill the lot.
  for (let seed = 0; seed < 300; seed++) {
    const s = newGame(seed)
    s.dealPool = 0
    s.sideDeals = 99
    s.contacts = 0
    for (const id of Object.keys(s.market.drift)) s.market.drift[id] = -0.9
    const o = spawn(s, 'lot')!
    expect(o.data.kind === 'lot' && o.data.contents.length).toBeGreaterThan(0)
  }
})
