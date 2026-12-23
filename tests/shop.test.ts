import { expect, test } from 'vitest'
import { byId } from '../src/sim/catalog'
import { apply, newGame, run } from '../src/sim/engine'
import { stockValue, units } from '../src/sim/stock'
import { addStock, available, release, reserve } from '../src/sim/stock'
import { wholeNumber } from '../src/sim/validate'

test('a new game left alone for 10 days makes sales and keeps gold', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const s = newGame(seed)
    const before = s.gold + stockValue(s)
    let low = Infinity
    for (let i = 0; i < 7200; i++) { run(s, 1); low = Math.min(low, s.gold) }
    expect(s.ledger.filter(e => e.cause.kind === 'sale').length).toBeGreaterThan(80)
    expect(low).toBeGreaterThanOrEqual(0)
    expect(s.gold + stockValue(s)).toBeGreaterThan(before)
  }
})

test('restocking never exceeds target, maximum price, capacity or gold', () => {
  const s = newGame(4)
  expect(apply(s, { type: 'setRestock', item: 'iron_sword', target: 8, maxPrice: 35 }).ok).toBe(true)
  for (let i = 0; i < 5000; i++) {
    const from = s.ledger.length
    run(s, 1)
    for (const e of s.ledger.slice(from)) if (e.cause.kind === 'restock' && e.cause.item === 'iron_sword') {
      expect(-e.amount / e.cause.qty!).toBeLessThanOrEqual(35)
      expect(s.stock.iron_sword.qty).toBeLessThanOrEqual(8)
    }
    expect(units(s)).toBeLessThanOrEqual(s.shop.capacity)
    expect(s.gold).toBeGreaterThanOrEqual(0)
  }
})

test('no sale falls below the minimum margin', () => {
  const s = newGame(6)
  apply(s, { type: 'setMinMargin', percent: 25 })
  apply(s, { type: 'setPrice', item: 'bread', price: 1 })
  run(s, 7200)
  const sales = s.ledger.filter(e => e.cause.kind === 'sale')
  expect(sales.length).toBeGreaterThan(20)
  for (const e of sales) expect(e.amount).toBeGreaterThanOrEqual(e.cause.cogs! * 1.25 - 1)
})

test('higher prices sell fewer', () => {
  const sold = (price: number) => {
    let n = 0
    for (let seed = 0; seed < 8; seed++) {
      const s = newGame(seed)
      apply(s, { type: 'setPrice', item: 'healing', price })
      run(s, 7200)
      n += s.ledger.filter(e => e.cause.kind === 'sale' && e.cause.item === 'healing').length
    }
    return n
  }
  const base = byId('healing').basePrice
  const [cheap, fair, dear] = [sold(Math.round(base * 0.8)), sold(base), sold(Math.round(base * 1.5))]
  expect(cheap).toBeGreaterThan(fair)
  expect(fair).toBeGreaterThan(dear)
})

test('reserved units are never sold', () => {
  const s = newGame(8)
  addStock(s, 'halberd', 2, 60)
  expect(reserve(s, 'halberd', 2)).toBe(true)
  expect(reserve(s, 'halberd', 1)).toBe(false)
  expect(available(s, 'halberd')).toBe(0)
  apply(s, { type: 'setPrice', item: 'halberd', price: 60 })
  run(s, 7200)
  expect(s.stock.halberd.qty).toBe(2)
  release(s, 'halberd', 2)
  expect(available(s, 'halberd')).toBe(2)
})

test('bad numbers are refused and change nothing', () => {
  const s = newGame(9)
  const before = JSON.stringify(s)
  for (const bad of [NaN, '', '  ', 'abc', -1, 1.5, 1e12, Infinity, null, undefined, {}] as never[]) {
    if (bad !== null) expect(apply(s, { type: 'setPrice', item: 'bread', price: bad }).ok).toBe(false)
    expect(apply(s, { type: 'buyStock', item: 'bread', qty: bad }).ok).toBe(false)
    expect(apply(s, { type: 'setRestock', item: 'bread', target: bad, maxPrice: 5 }).ok).toBe(false)
    expect(apply(s, { type: 'setMinMargin', percent: bad }).ok).toBe(false)
  }
  expect(apply(s, { type: 'setPrice', item: 'nonsense', price: 5 }).ok).toBe(false)
  expect(apply(s, { type: 'setPrice', item: '__proto__', price: 5 }).ok).toBe(false)
  expect(JSON.stringify(s)).toBe(before)
  expect(wholeNumber('12', 0, 20)).toBe(12)
})

test('buying by hand costs gold and respects capacity', () => {
  const s = newGame(10)
  const gold = s.gold
  expect(apply(s, { type: 'buyStock', item: 'bread', qty: 5 }).ok).toBe(true)
  expect(s.gold).toBeLessThan(gold)
  s.gold = 1e6
  expect(apply(s, { type: 'buyStock', item: 'twine', qty: 900 }).ok).toBe(false)
  expect(apply(s, { type: 'buyStock', item: 'crown_shard', qty: 1 }).ok).toBe(false)
})

test('clerks can be hired and dismissed, but one always stays', () => {
  const s = newGame(12)
  expect(apply(s, { type: 'fireClerk', clerkId: s.clerks[0].id }).ok).toBe(false)
  expect(apply(s, { type: 'hireClerk', candidateId: s.candidates[0].id }).ok).toBe(true)
  expect(s.clerks).toHaveLength(2)
  expect(apply(s, { type: 'hireClerk', candidateId: 'nobody' }).ok).toBe(false)
  expect(apply(s, { type: 'fireClerk', clerkId: s.clerks[0].id }).ok).toBe(true)
  expect(s.clerks).toHaveLength(1)
})

test('better clerks get better prices', () => {
  const income = (skill: number) => {
    let sum = 0, n = 0
    for (let seed = 0; seed < 6; seed++) {
      const s = newGame(seed)
      s.clerks[0].skill = skill
      run(s, 3600)
      for (const e of s.ledger) if (e.cause.kind === 'sale') { sum += e.amount / (e.cause.qty! * byId(e.cause.item!).basePrice); n++ }
    }
    return sum / n
  }
  expect(income(0.95)).toBeGreaterThan(income(0.05) * 1.03)
})

test('food spoils and the loss is recorded', () => {
  const s = newGame(13)
  apply(s, { type: 'setPrice', item: 'bread', price: 500 })
  addStock(s, 'bread', 10, 3)
  run(s, 720 * 5)
  expect(s.ledger.some(e => e.cause.kind === 'spoilage' && e.cause.item === 'bread' && e.cause.cogs! > 0)).toBe(true)
})
