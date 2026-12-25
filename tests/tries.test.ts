import { expect, test } from 'vitest'
import { dayEnds, nightEnds, watch } from '../src/sim/attempts'
import { byId } from '../src/sim/catalog'
import { loanLimit } from '../src/sim/costs'
import { applyGoblin, newSoul } from '../src/sim/goblins'
import type { Helper } from '../src/sim/helpers'
import { startHaggle } from '../src/sim/haggle'
import { post } from '../src/sim/ledger'
import { standings } from '../src/sim/feats'
import { applyShop, newShop, tickShop } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock } from '../src/sim/stock'
import { sell } from '../src/sim/customers'
import type { GameState } from '../src/sim/types'

const got = (s: GameState, id: string) => s.world!.trials.done.includes(id)
const run = (s: GameState, id: string) => s.world!.trials.run[id] ?? 0
const why = (s: GameState, id: string) => s.world!.trials.why[id]
/** A shop at the end of a day in which these things were sold. */
interface Sale { item: string; amount: number; cogs: number; times?: number }
function dayOfSales(sales: Sale[], today: Partial<GameState['world'] extends infer W ? W extends { trials: { today: infer T } } ? T : never : never> = {}): GameState {
  const s = newShop(3)
  s.tick = DAY - 1
  for (const x of sales) for (let i = 0; i < (x.times ?? 1); i++) post(s, x.amount, { kind: 'sale', item: x.item, qty: 1, cogs: x.cogs, note: '' })
  Object.assign(s.world!.trials.today, { bare: false, idle: false }, today)
  s.tick = DAY
  dayEnds(s)
  return s
}
const helper = (s: GameState, job: Helper['job'] = 'rest'): Helper => { const h = s.world!.candidates[0] as Helper; const x = { ...structuredClone(h), id: `w${s.world!.helpers.length}`, job, soul: newSoul() }; s.world!.helpers.push(x); return x }

const food = (amount: number, times = 1): Sale => ({ item: 'bread', amount, cogs: 0, times }), sword = (amount: number, cogs = 0, times = 1): Sale => ({ item: 'iron_sword', amount, cogs, times })
const DAYS: [id: string, name: string, sales: Sale[], today: object, earned: boolean, why?: RegExp][] = [
  ['onetrick', '1,000 from food', [food(100, 10)], {}, true],
  ['onetrick', '999 from food', [food(999)], {}, false, /Earned 999 of 1,000/],
  ['onetrick', 'a sword among it', [food(1000), sword(5)], {}, false, /Iron sword, which is not food/],
  ['charity', '30 at a loss', [sword(5, 6, 30)], {}, true],
  ['charity', '29 at a loss', [sword(5, 6, 29)], {}, false, /29 of 30/],
  ['charity', 'one without a loss', [sword(5, 6, 30), sword(6, 6)], {}, false, /without a loss/],
  ['bare', '500 with bare shelves', [sword(500)], { bare: true }, true],
  ['bare', '499', [sword(499)], { bare: true }, false, /499 of 500/],
  ['bare', 'with something on a shelf', [sword(900)], { bare: false }, false],
  ['proud', 'half a day cursed', [sword(1000)], { cursed: DAY / 2 }, true],
  ['proud', 'less than half a day', [sword(1000)], { cursed: DAY / 2 - 1 }, false],
  ['proud', 'too little profit', [sword(999)], { cursed: DAY }, false, /999 of 1,000/],
  ['themed', 'all day', [], { themed: DAY }, true],
  ['themed', 'most of a day', [], { themed: DAY - 9 }, false, /only part of the day/],
]
test.each(DAYS)('%s: %s', (id, _, sales, today, earned, reason) => {
  const s = dayOfSales(sales, today)
  expect(got(s, id)).toBe(earned)
  if (reason) expect(why(s, id)).toMatch(reason)
  // A day only partly seen proves nothing.
  expect(got(dayOfSales(sales, { ...today, whole: false }), id)).toBe(false)
})
test('three days of rest with a profit, all in a row', () => {
  const s = newShop(3); helper(s)
  const day = (idle: boolean, profit: number) => { s.tick += DAY - 1; post(s, profit, { kind: 'branch', note: '' }); s.world!.trials.today.idle = idle; s.tick++; dayEnds(s) }
  day(true, 9); day(true, 9); expect(run(s, 'holiday')).toBe(2)
  day(false, 9); expect([run(s, 'holiday'), why(s, 'holiday')]).toEqual([0, 'Somebody went back to work'])
  day(true, 9); day(true, 9); day(true, 9); expect(got(s, 'holiday')).toBe(true)
})
test('every tick shows whether shelves are bare, themed, and helpers at rest', () => {
  const s = newShop(3), w = s.world!, now = () => w.trials.today
  watch(s); expect([now().bare, now().idle, now().themed]).toEqual([true, false, 0])
  w.trials.today.idle = true; const h = helper(s); watch(s); expect(now().idle).toBe(true)
  h.job = 'carry'; watch(s); expect(now().idle).toBe(false)
  w.shelves[0][0] = { item: 'bread', qty: 1 }; w.shelves[0][1] = { item: 'cheese', qty: 1 }; watch(s); expect([now().bare, now().theme, now().themed]).toEqual([false, 'food', 1])
  w.shelves[0][2] = { item: 'dagger', qty: 1 }; watch(s); expect([now().theme, now().themed]).toEqual([null, 0])
  w.effects = [{ id: 'dread', until: 99 }]; watch(s); expect(now().cursed).toBe(1)
})
test('four nights in the red, then back', () => {
  const night = (s: GameState, gold: number) => { s.gold = gold; nightEnds(s) }, s = newShop(3)
  for (let i = 0; i < 3; i++) night(s, -5)
  night(s, 0); expect([got(s, 'brink'), why(s, 'brink')]).toEqual([false, 'Back above 0 after 3 of 4 nights'])
  for (let i = 0; i < 4; i++) night(s, -5)
  expect(got(s, 'brink')).toBe(false); night(s, 0); expect(got(s, 'brink')).toBe(true)
})
test('ten nights at the limit of the loan', () => {
  const s = newShop(3); s.loan = loanLimit(s)
  for (let i = 0; i < 9; i++) nightEnds(s)
  s.loan--; nightEnds(s); expect([got(s, 'borrowed'), run(s, 'borrowed')]).toEqual([false, 0])
  s.loan++; for (let i = 0; i < 10; i++) nightEnds(s)
  expect(got(s, 'borrowed')).toBe(true)
})
test('hated first, loved after, and not the other way round', () => {
  const s = newShop(3); s.reputation = 90; watch(s); s.reputation = 16; watch(s); s.reputation = 90; watch(s); expect(got(s, 'hated')).toBe(false)
  s.reputation = 15; watch(s); s.reputation = 84; watch(s); expect(got(s, 'hated')).toBe(false); s.reputation = 85; watch(s); expect(got(s, 'hated')).toBe(true)
})
test('a grudge turned to friendship, and a goblin talked round', () => {
  const s = newShop(3), w = s.world!, h = helper(s), r = (regard: number) => { w.folk.Mira = { visits: 1, bought: 0, talks: 0, regard, last: 1 } }
  r(3); h.soul.mood = 90; watch(s); expect([got(s, 'second'), got(s, 'talked')]).toEqual([false, false])
  r(-2); h.soul.mood = 19; watch(s); r(0); h.soul.mood = 60; watch(s); expect([got(s, 'second'), got(s, 'talked')]).toEqual([false, false])
  r(2); h.soul.mood = 70; watch(s); expect([got(s, 'second'), got(s, 'talked')]).toEqual([true, true])
})
test('exactly nothing in the purse, also while time stands still', () => {
  const s = newShop(3); s.gold = 1; watch(s); expect(got(s, 'nothing')).toBe(false)
  s.gold = 100; s.campaign.debtLeft = 5000; applyShop(s, { type: 'payDebt', amount: 100 }); expect([s.gold, got(s, 'nothing')]).toEqual([0, true])
})
test('selling at half the market price', () => {
  const s = newShop(3); addStock(s, 'iron_sword', 3, 1); const m = byId('iron_sword').basePrice
  sell(s, 'iron_sword', 1, m * 0.8, { kind: 'sale', note: '' }); sell(s, 'iron_sword', 1, 1, { kind: 'sale', clerk: 'w1', note: '' }); expect(got(s, 'generous')).toBe(false)
  sell(s, 'iron_sword', 1, 1, { kind: 'sale', note: '' }); expect(got(s, 'generous')).toBe(true)
})
/** Talks to somebody, and ends it at this share of their limit, or sends them off. */
function talk(s: GameState, end: 'limit' | 'under' | 'refuse'): void {
  addStock(s, 'iron_sword', 1, 1)
  const h = startHaggle(s, 'iron_sword')!; h.endsAt = 1e9; h.offer = h.maxPrice
  expect(applyShop(s, end === 'refuse' ? { type: 'haggleRefuse', id: h.id } : { type: 'haggleCounter', id: h.id, price: h.maxPrice - (end === 'under' ? 1 : 0) }).ok).toBe(true)
}
test('three haggles in a row at the exact limit', () => {
  const s = newShop(3); talk(s, 'limit'); talk(s, 'limit'); talk(s, 'under'); expect([run(s, 'mind'), why(s, 'mind')]).toEqual([0, expect.stringMatching(/would have paid/)])
  talk(s, 'limit'); talk(s, 'refuse'); talk(s, 'limit'); talk(s, 'limit'); expect(got(s, 'mind')).toBe(true)
})
test('five hagglers refused in a row, and thirty customers served', () => {
  const s = newShop(3); for (let i = 0; i < 4; i++) talk(s, 'refuse'); talk(s, 'under'); expect([got(s, 'nothanks'), run(s, 'nothanks')]).toEqual([false, 0])
  for (let i = 0; i < 5; i++) talk(s, 'refuse'); expect(got(s, 'nothanks')).toBe(true)
  for (let i = 0; i < 28; i++) talk(s, 'under'); expect(run(s, 'oneman')).toBe(29)
  dayEnds(s); expect(run(s, 'oneman')).toBe(0)
  for (let i = 0; i < 30; i++) talk(s, 'under'); expect(got(s, 'oneman')).toBe(true)
})
test('ten masterworks in a row', () => {
  const s = newShop(3); s.upgrades.push('workshop'); s.shop.capacity = 999; addStock(s, 'iron', 200, 1); addStock(s, 'oak', 200, 1); addStock(s, 'leather', 200, 1); addStock(s, 'steel', 200, 1); addStock(s, 'coal', 200, 1)
  const make = (skill: number) => expect(applyShop(s, { type: 'craft', item: 'iron_sword', skill })).toMatchObject({ ok: true })
  for (let i = 0; i < 9; i++) make(0.95); make(0.7); expect([run(s, 'steady'), why(s, 'steady')]).toEqual([0, 'Iron sword came out fine'])
  for (let i = 0; i < 10; i++) make(0.95); expect(got(s, 'steady')).toBe(true)
})
test('five wishes granted in a row', () => {
  const s = newShop(3), h = helper(s), ask = (yes: boolean) => { h.soul.ask = { id: 'dayoff', until: 1e9, sum: 0, item: '' }; expect(applyGoblin(s, { type: 'answer', helper: h.id, yes }).ok).toBe(true) }
  for (let i = 0; i < 4; i++) ask(true); ask(false); expect(run(s, 'soft')).toBe(0); for (let i = 0; i < 5; i++) ask(true); expect(got(s, 'soft')).toBe(true)
})
test('one goblin at level 5 in all four jobs, and all six kinds fed', () => {
  const s = newShop(3), h = helper(s), at = (id: string) => standings(s).find(x => x.feat.id === id)!
  h.soul.xp = { carry: 1300, counter: 1300, craft: 1300, repair: 1299 }; expect(at('jack').now).toBe(3); h.soul.xp.repair++; expect(at('jack').now).toBe(4)
  for (const k of ['weapons', 'armor', 'potions', 'food', 'materials'] as const) s.world!.cellar.record[k] = { fed: 1, spent: 0, back: 0, seen: {} }
  expect(at('picky').now).toBe(5); s.world!.cellar.record.curios = { fed: 1, spent: 0, back: 0, seen: {} }; expect(at('picky').now).toBe(6)
})
test('a whole day is seen when the clock runs by itself', () => {
  const s = newShop(3); s.gold = 9000; for (let i = 0; i < DAY * 2; i++) tickShop(s)
  expect(s.world!.trials.today).toMatchObject({ day: 3, whole: true, themed: 0 })
})
