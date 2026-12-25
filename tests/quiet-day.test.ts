import { expect, test } from 'vitest'
import { post } from '../src/sim/ledger'
import { newShop, tickShop } from '../src/sim/shop'
import { DAY, dayOf } from '../src/sim/state'

test('a day that earns a lot without a single sale ends like any other', () => {
  const s = newShop(3)
  while (dayOf(s.tick) < 2) tickShop(s)
  const start = s.tick
  // Nobody comes in, and the cellar coughs up a hoard.
  while (s.tick < start + DAY + 5) {
    s.world!.shelves.forEach(shelf => shelf.fill(null))
    if (s.tick === start + 100) post(s, 5000, { kind: 'fed', item: 'bread', qty: 1, cogs: 0, note: 'A hoard' })
    tickShop(s)
  }
  expect(dayOf(s.tick)).toBe(3)
  expect(s.ledger.some(e => dayOf(e.tick) === 2 && ['sale', 'haggle', 'night', 'order'].includes(e.cause.kind))).toBe(false)
})
