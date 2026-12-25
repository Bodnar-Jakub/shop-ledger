import { expect, test } from 'vitest'
import { applyStars, FEATS, freeStars, STARS, starsKnown, waiting } from '../src/sim/feats'
import { deserialize, serialize } from '../src/sim/save'
import { newShop } from '../src/sim/shop'
import { CORES, core, perk, PERK_COST, PERKS, tierId } from '../src/sim/stars'
import { DAY } from '../src/sim/state'

/** A shop with everything earned and collected. */
const rich = (seed = 3) => {
  const s = newShop(seed)
  for (const f of FEATS) s.world!.feats[f.id] = 1
  for (const c of CORES) for (let n = 1; n <= 4; n++) s.world!.feats[tierId(c.id, n)] = 1
  applyStars(s, { type: 'collectAll' })
  return s
}
test('there are 110 stars to earn, and perks for more than that', () => expect([FEATS.length, CORES.length, STARS, PERKS.length, PERK_COST]).toEqual([68, 6, 110, 16, 141]))
test('a reward counts once it is collected, and only once', () => {
  const s = newShop(3)
  s.world!.feats.gold1 = 5; s.world!.feats['core-trade-1'] = 5
  expect([waiting(s).length, freeStars(s), core(s.world, 'trade')]).toEqual([2, 0, 0])
  expect(applyStars(s, { type: 'collect', id: 'gold1' }).ok).toBe(true)
  expect(applyStars(s, { type: 'collect', id: 'gold1' }).ok).toBe(false)
  expect(applyStars(s, { type: 'collect', id: 'brink' }).ok).toBe(false)
  expect([waiting(s).length, freeStars(s)]).toEqual([1, 1])
  applyStars(s, { type: 'collectAll' })
  expect([freeStars(s), core(s.world, 'trade')]).toEqual([1, 0.01])
})
test('a perk needs its tier and its stars', () => {
  const s = newShop(3), w = s.world!
  Object.assign(w.feats, { gold1: 1, gold2: 1, 'core-trade-1': 1 })
  applyStars(s, { type: 'collect', id: 'gold1' }); applyStars(s, { type: 'collect', id: 'gold2' })
  expect(applyStars(s, { type: 'buyPerk', id: 'ear' })).toMatchObject({ ok: false, error: 'Opens with tier 1 of A growing trade.' })
  applyStars(s, { type: 'collectAll' })
  expect(applyStars(s, { type: 'buyPerk', id: 'ear' }).ok).toBe(true)
  expect([perk(w, 'ear'), freeStars(s)]).toEqual([0.05, 1])
  expect(applyStars(s, { type: 'buyPerk', id: 'ear' }).ok).toBe(false)
  expect(applyStars(s, { type: 'buyPerk', id: 'nonsense' }).ok).toBe(false)
})
test('a perk is given back whole, but not on the day it changed, and only while its room is free', () => {
  const s = rich(), had = freeStars(s), room = s.shop.capacity
  for (let i = 0; i < 3; i++) expect(applyStars(s, { type: 'buyPerk', id: 'corner' }).ok).toBe(true)
  expect([freeStars(s), s.shop.capacity]).toEqual([had - 9, room + 20])
  expect(applyStars(s, { type: 'dropPerk', id: 'corner' }).ok).toBe(false)
  s.tick += DAY
  s.shop.capacity = 45
  expect(applyStars(s, { type: 'dropPerk', id: 'corner' })).toMatchObject({ ok: false, error: 'Make room first: 20 spaces must be free.' })
  s.shop.capacity = room + 20
  expect(applyStars(s, { type: 'dropPerk', id: 'corner' }).ok).toBe(true)
  expect([freeStars(s), s.shop.capacity]).toEqual([had, room])
})
test('the showcase is chosen once a day', () => {
  const s = rich()
  expect(applyStars(s, { type: 'setShowcase', item: 'bread' }).ok).toBe(false)
  applyStars(s, { type: 'buyPerk', id: 'showcase' })
  expect(applyStars(s, { type: 'setShowcase', item: 'bread' }).ok).toBe(true)
  expect(applyStars(s, { type: 'setShowcase', item: 'dagger' }).ok).toBe(false)
  s.tick += DAY
  expect(applyStars(s, { type: 'setShowcase', item: 'dagger' }).ok).toBe(true)
})
test('stars are saved as they are, and damaged ones are refused', () => {
  const s = rich()
  applyStars(s, { type: 'buyPerk', id: 'ear' })
  const text = serialize(s), r = deserialize(text)
  expect(r.ok && serialize(r.state)).toBe(text)
  const x = JSON.parse(text)
  for (const stars of [null, {}, { ...x.world.stars, perks: { ear: 9 } }, { ...x.world.stars, perks: { nope: 1 } }, { ...x.world.stars, collected: [] }]) expect(deserialize(JSON.stringify({ ...x, world: { ...x.world, stars } })).ok).toBe(false)
  for (const trials of [null, {}, { ...x.world.trials, run: { mind: 'x' } }]) expect(deserialize(JSON.stringify({ ...x, world: { ...x.world, trials } })).ok).toBe(false)
  expect(starsKnown(s.world!.stars)).toBe(true)
})
