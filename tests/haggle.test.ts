import { expect, test } from 'vitest'
import { apply, newGame, run } from '../src/sim/engine'
import { type Haggle, PERSONALITIES, startHaggle } from '../src/sim/haggle'
import { marketPrice, wholesalePrice } from '../src/sim/market'
import { addStock, available } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'

function setup(seed: number, side: 'sell' | 'buy' = 'sell'): [GameState, Haggle] {
  const s = newGame(seed)
  addStock(s, 'mace', 2, 45); addStock(s, 'tonic', 3, 18)
  return [s, startHaggle(s, 'mace', side)!]
}
const live = (s: GameState, h: Haggle) => s.haggles.some(x => x.id === h.id)
const result = (s: GameState, h: Haggle) => s.haggleResults.find(r => r.id === h.id)

test('asking for no more than the hidden limit can succeed, asking for more never does', () => {
  let under = 0
  for (let seed = 0; seed < 500; seed++) {
    const [s, h] = setup(seed)
    apply(s, { type: 'haggleCounter', id: h.id, price: h.maxPrice + 1 })
    expect(result(s, h)?.price ?? 0).toBe(0)
    const [t, g] = setup(seed)
    apply(t, { type: 'haggleCounter', id: g.id, price: g.maxPrice })
    if (result(t, g)?.price === g.maxPrice) under++
  }
  expect(under).toBeGreaterThan(100)
  expect(under).toBeLessThan(500)
})

test('buying mirrors selling', () => {
  for (let seed = 0; seed < 200; seed++) {
    const [s, h] = setup(seed, 'buy')
    expect(h.offer).toBeGreaterThanOrEqual(h.maxPrice)
    const gold = s.gold, had = s.stock.mace.qty
    apply(s, { type: 'haggleCounter', id: h.id, price: h.maxPrice - 1 })
    expect(s.gold).toBe(gold)
    if (!live(s, h)) continue
    const offer = h.offer
    expect(apply(s, { type: 'haggleCounter', id: h.id, price: offer }).ok).toBe(true)
    expect(s.gold).toBe(gold - offer)
    expect(s.stock.mace.qty).toBe(had + 1)
  }
})

test('every haggle ends within 3 moves', () => {
  for (let seed = 0; seed < 600; seed++) {
    const [s, h] = setup(seed)
    let moves = 0
    while (live(s, h) && moves < 9) {
      moves++
      const c = [
        { type: 'haggleCounter', id: h.id, price: Math.round(h.maxPrice * 1.3) },
        { type: 'haggleQuality', id: h.id },
      ] as const
      expect(apply(s, c[(seed + moves) % 2]).ok).toBe(true)
    }
    expect(moves).toBeLessThanOrEqual(3)
  }
})

test('accepting the standing offer always closes the deal', () => {
  const [s, h] = setup(3)
  const gold = s.gold, offer = h.offer
  apply(s, { type: 'haggleCounter', id: h.id, price: offer })
  expect(s.gold).toBe(gold + offer)
  expect(s.stock.mace.qty).toBe(1)
  expect(result(s, h)).toMatchObject({ price: offer })
})

test('walking away costs only that sale', () => {
  const [s, h] = setup(4)
  const { gold, reputation } = s
  expect(available(s, 'mace')).toBe(1)
  apply(s, { type: 'haggleRefuse', id: h.id })
  expect([s.gold, s.reputation, available(s, 'mace')]).toEqual([gold, reputation, 2])
})

test('no single move is best for every personality', () => {
  const profit: Record<string, Record<string, [number, number]>> = {}
  const moves = ['counter', 'quality', 'bundle'] as const
  for (let seed = 0; seed < 2000; seed++) for (const move of moves) {
    const [s, h] = setup(seed)
    const before = s.gold
    const maces = s.stock.mace.qty, tonics = s.stock.tonic.qty
    const value = { mace: wholesalePrice(s, 'mace'), tonic: wholesalePrice(s, 'tonic') }
    const ask = Math.round(marketPrice(s, 'mace') * 1.12)
    let bundled = false
    while (live(s, h)) {
      if (move === 'quality') apply(s, { type: 'haggleQuality', id: h.id })
      else if (move === 'counter') apply(s, { type: 'haggleCounter', id: h.id, price: Math.max(ask, h.offer) })
      else if (!bundled) { apply(s, { type: 'haggleBundle', id: h.id, item: 'tonic' }); bundled = true }
      else apply(s, { type: 'haggleCounter', id: h.id, price: h.offer })
    }
    const gain = s.gold - before - (maces - (s.stock.mace?.qty ?? 0)) * value.mace - (tonics - (s.stock.tonic?.qty ?? 0)) * value.tonic
    const cell = ((profit[h.personality] ??= {})[move] ??= [0, 0])
    cell[0] += gain; cell[1]++
  }
  const best = PERSONALITIES.map(p => moves.reduce((a, b) => (profit[p][b][0] / profit[p][b][1] > profit[p][a][0] / profit[p][a][1] ? b : a)))
  expect(new Set(best).size, JSON.stringify(profit)).toBeGreaterThanOrEqual(3)
})

test('an untouched haggle is completed by the clerk', () => {
  let done = 0
  for (let seed = 0; seed < 50; seed++) {
    const [s, h] = setup(seed)
    run(s, h.endsAt - s.tick + 1)
    expect(live(s, h)).toBe(false)
    const r = result(s, h)
    if (r && r.price > 0) { done++; expect(r.price).toBe(r.clerkPrice); expect(r.price).toBeLessThanOrEqual(r.best) }
  }
  expect(done).toBeGreaterThan(40)
})

test('bad prices and ended haggles are refused', () => {
  const [s, h] = setup(5)
  for (const price of [NaN, 0, -4, 1.5, 1e12, '' as never]) expect(apply(s, { type: 'haggleCounter', id: h.id, price }).ok).toBe(false)
  apply(s, { type: 'haggleRefuse', id: h.id })
  const gold = s.gold
  expect(apply(s, { type: 'haggleCounter', id: h.id, price: 10 }).ok).toBe(false)
  expect(s.gold).toBe(gold)
})

test('pointing out flaws never buys anything by itself', () => {
  for (let seed = 0; seed < 300; seed++) {
    const [s, h] = setup(seed, 'buy')
    const gold = s.gold
    while (live(s, h)) apply(s, { type: 'haggleQuality', id: h.id })
    expect(s.gold).toBe(gold)
  }
})

test('the clerk comparison includes an item added to the deal', () => {
  for (let seed = 0; seed < 50; seed++) {
    const [s, h] = setup(seed)
    const alone = h.clerkPrice, extra = marketPrice(s, 'tonic')
    apply(s, { type: 'haggleBundle', id: h.id, item: 'tonic' })
    expect((result(s, h) ?? h).clerkPrice).toBe(alone + extra)
  }
})
