import { expect, test } from 'vitest'
import { solo } from '../src/bots/solo'
import { byId } from '../src/sim/catalog'
import { calm, feel, FOLK, greet, lookOf, readable, regardOf, regularOf, talked, temperOf, warmth } from '../src/sim/folk'
import { PERSONALITIES } from '../src/sim/haggle'
import { CHATTER, fill, GOSSIP, TALK, YOURS } from '../src/sim/lines'
import { deserialize, serialize } from '../src/sim/save'
import { applyShop, atCounter, newShop, tickShop } from '../src/sim/shop'
import type { GameState } from '../src/sim/types'

/** Plays on until someone who wants to haggle stands at the counter. */
function untilHaggle(seed: number, ready: (s: GameState) => void = () => {}): GameState {
  let found: GameState | null = null
  solo(seed, 12, { haggles: true }, s => { if (!found && atCounter(s)?.haggles && !s.haggles.length) found = structuredClone(s) })
  ready(found!)
  return found!
}

test('the same person always has the same face and temper, and nobody is in the shop twice', () => {
  const faces = new Map<string, number>()
  solo(5, 20, { haggles: true }, s => {
    const names = s.world!.customers.filter(c => c.state !== 'leaving').map(c => c.name)
    expect(new Set(names).size).toBe(names.length)
    for (const c of s.world!.customers) { expect(faces.get(c.name) ?? c.look).toBe(c.look); faces.set(c.name, c.look) }
  })
  expect(faces.size).toBeGreaterThan(30)
  const s = newShop(5)
  for (const p of PERSONALITIES) expect(FOLK.filter(n => temperOf(s, n) === p).length, p).toBeGreaterThan(3)
  expect(new Set(FOLK).size).toBe(FOLK.length)
  expect(lookOf(s, 'Mira')).not.toBe(lookOf(newShop(6), 'Mira'))
})
test('people remember, and it fades', () => {
  const s = newShop(1)
  for (let i = 0; i < 20; i++) feel(s, 'Mira', 1)
  expect(regardOf(s, 'Mira')).toBe(5)
  expect(warmth(s, 'Mira')).toBeCloseTo(1.03)
  expect(calm(s, 'Mira')).toBe(20)
  for (let i = 0; i < 20; i++) greet(s, 'Mira')
  expect(regardOf(s, 'Mira')).toBeLessThan(0.3)
  feel(s, 'Bram', -99)
  expect([regardOf(s, 'Bram'), warmth(s, 'Bram')]).toEqual([-5, 0.97])
  for (let i = 0; i < 2; i++) talked(s, 'Bram')
  expect(readable(s, 'Bram')).toBe(false)
  talked(s, 'Bram')
  expect(readable(s, 'Bram')).toBe(true)
})
test('a friend offers more over the counter than someone with a grudge', () => {
  const open = (regard: number) => { const s = untilHaggle(11, x => { x.world!.folk[atCounter(x)!.name].regard = regard }); applyShop(s, { type: 'serve' }); return s.haggles[0] }
  const friend = open(5), grudge = open(-5)
  expect(friend.maxPrice).toBeGreaterThan(grudge.maxPrice)
  expect(friend.offer).toBeGreaterThanOrEqual(grudge.offer)
  expect(friend.offer).toBeLessThanOrEqual(friend.maxPrice)
})
test('making someone wait until they leave is remembered', () => {
  const s = newShop(2), w = s.world!, cross = new Set<string>()
  // Goods on the shelf, and nobody behind the counter.
  w.shelves[0] = w.crates.splice(0).map(({ item, qty }) => ({ item, qty }))
  for (let i = 0; i < 1400; i++) { tickShop(s); for (const c of w.customers) if (c.mood === 'cross' && !cross.has(c.id)) { cross.add(c.id); expect(regardOf(s, c.name)).toBeLessThan(0) } }
  expect(cross.size).toBeGreaterThan(5)
})
test('the talk is kept, names the standing offer, and ends with a last word', () => {
  const s = untilHaggle(11)
  applyShop(s, { type: 'serve' })
  const h = s.haggles[0], c = s.world!.customers.find(x => x.haggle === h.id)!
  expect(h.personality).toBe(temperOf(s, c.name))
  expect(h.talk).toHaveLength(1)
  h.patience = 3
  applyShop(s, { type: 'haggleCounter', id: h.id, price: h.maxPrice * 3 })
  expect(h.talk).toHaveLength(3)
  expect(h.talk![1]).toMatchObject({ you: true })
  expect(h.talk![1].text).toContain((h.maxPrice * 3).toLocaleString('en-US'))
  expect(h.reply).toContain(h.offer.toLocaleString('en-US'))
  applyShop(s, { type: 'haggleRefuse', id: h.id })
  expect(TALK.refused[h.personality]).toContain(s.haggleResults.at(-1)!.words)
  expect(c.said).toBe(s.haggleResults.at(-1)!.words)
})
test('every line is whole: prices are named, and nothing is left unfilled', () => {
  const words = { x: 1234, item: 'iron sword', extra: 'bread', want: 'potions' }
  for (const [moment, by] of Object.entries(TALK)) for (const p of PERSONALITIES) {
    expect(new Set(by[p]).size).toBe(by[p].length)
    for (let i = 0; i < by[p].length; i++) {
      const t = fill(by[p], i, words)
      expect(t).not.toMatch(/[{}]/)
      if (!['deal', 'walk', 'refused'].includes(moment)) expect(t, `${moment} ${p}`).toContain('1,234')
      if (moment !== 'bundle') expect(by[p][i]).not.toContain('{extra}')
    }
  }
  for (const list of [...Object.values(YOURS), ...Object.values(CHATTER), ...Object.values(GOSSIP)]) for (let i = 0; i < list.length; i++) expect(fill(list, i, words)).not.toMatch(/[{}]|undefined/)
})
test('people speak up for a reason, and speaking never touches the dice', () => {
  const heard = new Set<string>()
  solo(8, 15, { haggles: true, slow: 12 }, s => { for (const c of s.world!.customers) if (c.said && c.saidAt === s.tick) heard.add(c.said) })
  expect(heard.size).toBeGreaterThan(40)
  const s = newShop(3), quiet = structuredClone(s)
  for (let i = 0; i < 3000; i++) { tickShop(s); tickShop(quiet); for (const c of quiet.world!.customers) { delete c.said; delete c.saidAt } }
  expect(s.rng).toBe(quiet.rng)
})
test('someone who finds a thing too dear may take a cheaper one instead', () => {
  let swaps = 0
  for (const seed of [6, 7, 8]) solo(seed, 25, { haggles: true }, s => { for (const c of s.world!.customers) if (c.saidAt === s.tick && c.item && CHATTER.swap.some((_, i) => fill(CHATTER.swap, i, { item: byId(c.item!).name.toLowerCase() }) === c.said)) { swaps++; expect(c.state).toBe('toQueue') } })
  expect(swaps).toBeGreaterThan(5)
})
test('memories are saved, and damaged ones refused', () => {
  const { s } = solo(4, 5, { haggles: true }), r = deserialize(serialize(s))
  expect(r.ok && r.state.world!.folk).toEqual(s.world!.folk)
  expect(regularOf(s, 'toString')).toBeUndefined()
  for (const bad of [null, [], { Mira: null }, { Mira: { visits: 'x' } }]) { const d = JSON.parse(serialize(newShop(4))); d.world.folk = bad; expect(deserialize(JSON.stringify(d)).ok).toBe(false) }
})
