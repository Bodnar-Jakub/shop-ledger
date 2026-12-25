import { expect, test } from 'vitest'
import { rent } from '../src/sim/costs'
import { cryShare } from '../src/sim/customers'
import { greet } from '../src/sim/folk'
import { goblinNight, learn, newSoul } from '../src/sim/goblins'
import { wearOf, type Helper } from '../src/sim/helpers'
import { startHaggle } from '../src/sim/haggle'
import { orderPrice } from '../src/sim/market'
import { applyShop, deliveryTime, newShop, takers, tickShop as tick } from '../src/sim/shop'
import { tierId } from '../src/sim/stars'
import { newStand, shown } from '../src/sim/stands'
import { addStock } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'

const levels = (id: string, of: (s: GameState) => number, n = 3) => [0, 1, 2, 3].slice(0, n + 1).map(x => { const s = newShop(3); if (x) s.world!.stars.perks[id] = x; return of(s) })
const tiers = (id: string, of: (s: GameState) => number) => [0, 1, 2, 3, 4].map(x => { const s = newShop(3); if (x) s.world!.stars.collected.push(tierId(id, x)); return of(s) })
const share = (xs: number[]) => xs.map(x => Math.round((x / xs[0]) * 1000) / 1000)

test.each<[string, (s: GameState) => number, number[]]>([
  ['carts', deliveryTime, [100, 95, 90, 85]],
  ['loud', cryShare, [1.8, 1.85, 1.9, 1.95]],
  ['friendly', s => { s.world!.folk.Mira = { visits: 1, bought: 0, talks: 0, regard: 1, last: 1 }; return greet(s, 'Mira').regard }, [0.85, 0.86, 0.87, 0.88]],
  ['joints', wearOf, share([1, 0.95, 0.9, 0.85]).map(x => x * wearOf(newShop(3)))],
])('%s at every level', (id, of, want) => levels(id, of).forEach((x, i) => expect(x).toBeCloseTo(want[i], 6)))
test('rent is lower', () => { const all = (s: GameState) => { s.upgrades.push('rack', 'vault'); for (let i = 0; i < 3; i++) s.world!.shelves.push(Array(9).fill(null)); return rent(s) }; expect(levels('thrifty', all)).toEqual([65, 63, 62, 61]) })
test('moods drop slower, and rise as before', () => {
  const night = (mood: number) => (s: GameState) => { const h = { ...structuredClone(s.world!.candidates[0]), id: 'w1', job: 'carry', soul: { ...newSoul(), mood } } as Helper; s.world!.helpers.push(h); s.world!.meals = 'none'; goblinNight(s); return h.soul.mood }
  const down = levels('master', night(100)); expect(down).toEqual([87, 87, 88, 89]); expect(new Set(levels('master', night(5))).size).toBe(1)
})
test('a refused price is sometimes free', () => {
  const kept = (s: GameState) => { let free = 0; for (let i = 0; i < 1500; i++) { addStock(s, 'iron_sword', 1, 1); const h = startHaggle(s, 'iron_sword')!; h.endsAt = 1e9; h.patience = 3; applyShop(s, { type: 'haggleCounter', id: h.id, price: h.maxPrice * 3 }); if (h.patience === 3) free++; applyShop(s, { type: 'haggleRefuse', id: h.id }) } return free / 1500 }
  const xs = levels('ear', kept); expect(xs[0]).toBe(0); [0.05, 0.1, 0.15].forEach((x, i) => expect(Math.abs(xs[i + 1] - x)).toBeLessThan(0.03))
})
test('orders cost less with each tier', () => expect(tiers('money', s => orderPrice(s, 'iron_sword', 40)).map((x, _, a) => Math.round((1 - x / a[0]) * 100))).toEqual([0, 1, 2, 3, 4]))
test('furniture earns more', () => expect(tiers('shop', s => { s.world!.stands[0] = { ...newStand(), kind: 'food' }; return Math.round(shown(s.world!, 0) * 100) })).toEqual([106, 107, 108, 110, 112]))
test('customers accept more', () => { const xs = tiers('trade', s => takers(s, 'bread', 7)); for (let i = 1; i < 5; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]) })
test('goblins learn faster', () => expect(tiers('crew', s => { const h = { ...structuredClone(s.world!.candidates[0]), id: 'w1', soul: newSoul() } as Helper; learn(s, h, { do: 'craft', item: 'dagger' } as never); return h.soul.xp.craft })).toEqual([3, 3.15, 3.3, 3.45, 3.6]))
test('the showcase item sells for more, at the counter and in a haggle', () => {
  const unit = (level: number, item: string) => { let sum = 0; for (let seed = 1; seed < 7; seed++) { const s = newShop(seed); if (level) { s.world!.stars.perks.showcase = level; s.world!.stars.showcase = { item, day: 1 } } addStock(s, 'silver_ring', 60, 1); s.world!.shelves[0] = Array(6).fill(null).map(() => ({ item: 'silver_ring', qty: 10 })); for (let i = 0; i < 700; i++) { tick(s); for (const c of s.world!.customers) if (c.item) sum += c.unit } } return sum }
  const base = unit(0, ''); expect(unit(3, 'silver_ring') / base).toBeGreaterThan(1.06); expect(unit(3, 'silver_ring') / base).toBeLessThan(1.1); expect(unit(3, 'bread')).toBe(base)
})
