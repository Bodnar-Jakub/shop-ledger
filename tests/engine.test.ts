import { expect, test } from 'vitest'
import { newGame, run } from '../src/sim/engine'
import { ledgerSum, post } from '../src/sim/ledger'
import { randInt } from '../src/sim/rng'
import { clockOf, dayOf } from '../src/sim/state'

test('same seed gives identical JSON after 7200 ticks', () => {
  const a = newGame(7), b = newGame(7)
  run(a, 7200); run(b, 7200)
  expect(a.tick).toBe(7200)
  expect(JSON.stringify(a)).toBe(JSON.stringify(b))
})

test('different seeds differ', () => {
  const draw = (seed: number) => { const s = newGame(seed); return Array.from({ length: 5 }, () => randInt(s, 0, 1000)) }
  expect(draw(1)).not.toEqual(draw(2))
})

test('clock and day', () => {
  expect(clockOf(0)).toBe('08:00')
  expect(clockOf(719)).toBe('19:59')
  expect(dayOf(719)).toBe(1)
  expect(dayOf(720)).toBe(2)
})

test('gold equals starting gold plus the ledger sum, also after old entries are rolled up', () => {
  const s = newGame(3)
  for (let d = 0; d < 45; d++) {
    post(s, 10, { kind: 'sale', item: 'bread', note: 'x' })
    post(s, -3, { kind: 'rent', note: 'y' })
    run(s, 720)
  }
  expect(s.gold).toBe(s.startGold + ledgerSum(s))
  expect(dayOf(s.tick) - dayOf(s.ledger[0].tick)).toBeLessThanOrEqual(30)
})

test('gold stays whole', () => {
  const s = newGame(3)
  post(s, 1.6, { kind: 'sale', note: 'x' })
  expect(Number.isInteger(s.gold)).toBe(true)
})
