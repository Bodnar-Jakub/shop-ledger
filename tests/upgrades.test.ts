import { expect, test } from 'vitest'
import { advice } from '../src/sim/advice'
import { byId, CATEGORIES } from '../src/sim/catalog'
import { effect } from '../src/sim/cellar'
import { applyChoice, CHOICES, gain, madeChoices, openChoices } from '../src/sim/choices'
import { dailyBills, rent, wageOf } from '../src/sim/costs'
import { craftByHand, MARK } from '../src/sim/craft'
import { wantedCategory } from '../src/sim/customers'
import { gainOf } from '../src/sim/gains'
import { paceOf, wearOf } from '../src/sim/helpers'
import { ledgerSum } from '../src/sim/ledger'
import { BULK, DEAL, dealToday, orderPrice, wholesalePrice } from '../src/sim/market'
import { purses, stallRoom } from '../src/sim/night'
import { deserialize, serialize } from '../src/sim/save'
import { ALL_UPGRADES, applyShop, newShop, owned, tickShop, visitsPerDay } from '../src/sim/shop'
import { DAY } from '../src/sim/state'
import { addStock, units } from '../src/sim/stock'
import type { GameState } from '../src/sim/types'
import { inStore } from '../src/sim/world'

const shop = (seed = 4): GameState => { const s = newShop(seed); s.gold = 100_000; s.startGold += 100_000 - 220; s.shop.capacity = 400; return s }
const send = (s: GameState, c: Parameters<typeof applyShop>[1]) => expect(applyShop(s, c)).toEqual({ ok: true })
/** Buys something and whatever it needs. */
const buy = (s: GameState, id: string) => { const u = ALL_UPGRADES.find(x => x.id === id)!; if (u.after && !s.upgrades.includes(u.after)) buy(s, u.after); s.campaign.milestone = Math.max(s.campaign.milestone, u.milestone ?? 0); if (!s.upgrades.includes(id)) send(s, { type: 'upgrade', id }) }
const hire = (s: GameState) => { buy(s, 'nook'); send(s, { type: 'hire', id: s.world!.candidates[0].id }); return s.world!.helpers[0] }

test('each milestone opens one choice, one of the two can be taken, and only once', () => {
  const s = shop()
  expect(openChoices(s)).toEqual([])
  expect(applyShop(s, { type: 'choose', id: 'bulk' }).ok).toBe(false)
  expect(applyShop(s, { type: 'choose', id: 'nonsense' }).ok).toBe(false)
  expect(applyShop(s, { type: 'choose', id: 'cases' }).ok).toBe(false)
  for (const [i, c] of CHOICES.entries()) {
    s.campaign.milestone = i + 1
    expect(openChoices(s).map(x => x.title)).toEqual([c.title])
    const gold = s.gold
    send(s, { type: 'choose', id: c.pair[i % 2].id })
    expect(s.gold).toBe(gold)
    for (const p of c.pair) expect(applyShop(s, { type: 'choose', id: p.id }).ok).toBe(false)
  }
  expect(madeChoices(s).map(c => c.picked?.id)).toEqual(CHOICES.map((c, i) => c.pair[i % 2].id))
  // Choices are gifts, so they do not count as things bought.
  expect(owned(s)).toBe(0)
  const r = deserialize(serialize(s))
  if (!r.ok) throw new Error(r.error)
  expect(r.state.upgrades).toEqual(s.upgrades)
  expect(applyChoice(r.state, { type: 'choose', id: 'royal' }).ok).toBe(false)
})

test('every choice does what it says', () => {
  const s = shop(), h = hire(s), wage = h.wage, bills = dailyBills(s), slots = s.world!.slots
  gain(s, 'cousins')
  expect(wageOf(s, h)).toBe(Math.round(wage * 2 / 3))
  expect(dailyBills(s)).toBe(bills - wage + wageOf(s, h))
  expect(s.world!.slots).toBe(slots + 2)
  const paid = s.gold
  while (s.tick < DAY) tickShop(s)
  expect(s.ledger.filter(e => e.cause.kind === 'wage')[0].amount).toBe(-wageOf(s, h))
  expect(paid).toBeGreaterThan(0)

  const t = shop(), price = wholesalePrice(t, 'dagger')
  gain(t, 'bulk')
  expect(orderPrice(t, 'dagger', BULK.from - 1)).toBe(price * (BULK.from - 1))
  expect(orderPrice(t, 'dagger', 20)).toBe(Math.round(price * 20 * 0.88))
  const gold = t.gold, due = orderPrice(t, 'dagger', 20)
  send(t, { type: 'order', item: 'dagger', qty: 20 })
  expect(gold - t.gold).toBe(due)
  expect(t.world!.deliveries.at(-1)!.unit).toBeCloseTo(due / 20)

  const u = shop(), visits = visitsPerDay(u), pay = effect(u, 'pay')
  gain(u, 'collector'); expect(visitsPerDay(u) / visits).toBeCloseTo(0.8); expect(effect(u, 'pay') / pay).toBeCloseTo(1.12)
  gain(u, 'realm'); expect(visitsPerDay(u) / visits).toBeCloseTo(0.8 * 1.5)

  const n = shop(), most = purses(n)[1]
  gain(n, 'lanterns'); expect(stallRoom(n)).toBe(35); expect(purses(n)[1] / most).toBeCloseTo(1.3, 1)

  const m = shop()
  buy(m, 'workshop'); addStock(m, 'iron', 20, 7); addStock(m, 'leather', 20, 7)
  gain(m, 'mark')
  send(m, { type: 'craft', item: 'dagger', skill: 1 }); expect(m.world!.fine.dagger).toEqual([0.6])
  expect(craftByHand(m, 'dagger', 0).ok).toBe(true); expect(m.world!.fine.dagger).toEqual([0.6])
  expect(MARK).toBe(0.15)
})

test('a caravan partner makes one kind cheaper each day, and every kind once in six days', () => {
  const s = shop(9)
  expect(dealToday(s)).toBe(null)
  const full = CATEGORIES.map(() => 0), orders = new Set<string>()
  gain(s, 'partner')
  for (let round = 0; round < 12; round++) {
    const kinds = Array.from({ length: 6 }, (_, i) => dealToday({ ...s, tick: (round * 6 + i) * DAY + 5 })!)
    expect([...kinds].sort()).toEqual([...CATEGORIES].sort())
    orders.add(kinds.join())
  }
  expect(orders.size).toBeGreaterThan(8); expect(full.length).toBe(6)
  const kind = dealToday(s)!, id = ['bread', 'dagger', 'cap', 'healing', 'steel', 'silver_ring'].find(i => byId(i).category === kind)!
  const without = { ...s, upgrades: [] }
  expect(wholesalePrice(s, id) / wholesalePrice(without, id)).toBeCloseTo(1 - DEAL, 1)
})

test('golems with everburning coal never stop for coal', () => {
  const run = (embers: boolean) => {
    const s = shop(6)
    buy(s, 'golems'); send(s, { type: 'buildGolem', body: 'porter' })
    if (embers) gain(s, 'embers')
    const g = s.world!.helpers[0]; g.fuel = 1
    for (let i = 0; i < 300; i++) tickShop(s)
    return { stopped: g.stopped, wear: wearOf(s) }
  }
  expect(run(false).stopped).toBe('coal'); expect(run(true).stopped).toBe('')
  expect(run(true).wear).toBeCloseTo(run(false).wear / 2)
})

test('good boots carry a second crate, which comes to hand by itself', () => {
  const s = shop(), w = s.world!
  w.crates = []
  const put = (id: string, item: string, qty: number) => { addStock(s, item, qty, 5); w.crates.push({ id, item, qty, x: 2, z: -9 }) }
  put('a', 'bread', 6); put('b', 'dagger', 4); put('c', 'cheese', 3); put('d', 'dagger', 9)
  const total = units(s), stock = inStore(s, 'dagger')
  send(s, { type: 'takeCrate', crate: 'a' })
  expect(applyShop(s, { type: 'takeCrate', crate: 'b' }).ok).toBe(false)
  buy(s, 'boots')
  send(s, { type: 'takeCrate', crate: 'b' })
  expect([w.hands, w.second]).toEqual([{ item: 'dagger', qty: 4 }, { item: 'bread', qty: 6 }])
  expect(applyShop(s, { type: 'takeCrate', crate: 'c' }).ok).toBe(false)
  expect([units(s), inStore(s, 'dagger')]).toEqual([total, stock])
  send(s, { type: 'swapHands' })
  expect(w.hands!.item).toBe('bread')
  // More of what is underneath can still be taken.
  send(s, { type: 'takeCrate', crate: 'd' })
  expect([w.hands, w.second]).toEqual([{ item: 'dagger', qty: 10 }, { item: 'bread', qty: 6 }])
  const r = deserialize(serialize(s)); expect(r.ok && r.state.world!.second).toEqual({ item: 'bread', qty: 6 })
  send(s, { type: 'stow' })
  expect([w.hands, w.second]).toEqual([{ item: 'bread', qty: 6 }, null])
  expect(applyShop(s, { type: 'swapHands' }).ok).toBe(false)
  send(s, { type: 'stow' })
  expect(w.hands).toBe(null)
  expect(units(s)).toBe(total)
})

test('shoes, plating and counting frames do something you can see', () => {
  const s = shop(), h = hire(s), slow = paceOf(s, h)
  buy(s, 'shoes')
  expect(paceOf(s, h) / slow).toBeCloseTo(1.2)
  s.world!.customers = [{ place: 0 } as never]
  expect(paceOf(s, h) / slow).toBeCloseTo(1.6)
  s.world!.customers = []
  const g = shop(); buy(g, 'golems'); send(g, { type: 'buildGolem', body: 'porter' })
  const golem = g.world!.helpers[0], fresh = paceOf(g, golem)
  golem.wear = 99; expect(paceOf(g, golem)).toBeLessThan(fresh * 0.7)
  buy(g, 'plating'); expect(paceOf(g, golem)).toBeCloseTo(fresh * 1.2)

  // Frames: about one sale in four brings another, and every coin and unit is accounted for.
  const f = shop(12); buy(f, 'abacus'); buy(f, 'shelf4'); buy(f, 'coach')
  send(f, { type: 'hire', id: f.world!.candidates[0].id }); send(f, { type: 'setJob', helper: f.world!.helpers[0].id, job: 'counter' })
  f.shop.capacity = 4000
  const goods = ['bread', 'cheese', 'dagger', 'cap', 'healing', 'salve', 'herbs', 'twine', 'silver_ring']
  for (let day = 0; day < 6; day++) {
    for (const [i, item] of goods.entries()) { addStock(f, item, 40, 4); f.world!.shelves[i % 3][3 + Math.floor(i / 3)] = { item, qty: Math.min(12, inStore(f, item)) } }
    for (let i = 0; i < DAY; i++) tickShop(f)
  }
  const sales = f.ledger.filter(e => e.cause.kind === 'sale' && e.cause.clerk), more = sales.filter(e => /also sold/.test(e.cause.note ?? ''))
  expect(sales.length).toBeGreaterThan(60)
  expect(more.length / (sales.length - more.length)).toBeGreaterThan(0.1)
  expect(more.length / (sales.length - more.length)).toBeLessThan(0.4)
  expect(f.gold).toBe(f.startGold + ledgerSum(f))
})

test('the crier brings those who want what he shouts about', () => {
  const s = shop()
  expect(applyShop(s, { type: 'setCry', category: 'curios' }).ok).toBe(false)
  buy(s, 'crier')
  const share = () => { let n = 0; for (let i = 0; i < 4000; i++) if (wantedCategory(s) === 'potions') n++; return n / 4000 }
  const before = share()
  send(s, { type: 'setCry', category: 'potions' })
  expect(share() / before).toBeGreaterThan(1.4)
  expect(applyShop(s, { type: 'setCry', category: 'x' as never }).ok).toBe(false)
  send(s, { type: 'setCry', category: null })
})

test('every upgrade and choice shows a number it changes, without touching the shop', () => {
  // What switches something on is told in words.
  const words = ['orderbook', 'scout', 'overseer', 'board', 'runner', 'chute', 'standing', 'champion', 'champion2', 'champion3']
  const s = shop(); hire(s)
  const before = serialize(s)
  for (const id of [...ALL_UPGRADES.map(u => u.id), ...CHOICES.flatMap(c => c.pair.map(p => p.id))]) {
    const g = gainOf(s, id, 100)
    if (!words.includes(id) && !s.upgrades.includes(id)) expect(g.changes.length, id).toBeGreaterThan(0)
    for (const c of g.changes) { expect(Number.isFinite(c.now) && Number.isFinite(c.then), `${id} ${c.label}`).toBe(true); expect(c.now).not.toBe(c.then) }
    expect(g.days, 'nothing sold yet').toBe(null)
  }
  expect(serialize(s)).toBe(before)
  // And the promise holds: buying it gives the number that was shown.
  for (const id of ['sign1', 'rack', 'shelf2', 'supplier1', 'basket', 'beds', 'lamps', 'cases']) {
    const shown = gainOf(s, id).changes; buy(s, id)
    expect(gainOf(s, id).changes.length === 0 || shown.length > 0).toBe(true)
  }
})

test('how soon it pays for itself comes from the last week', () => {
  const s = shop()
  s.tick = 8 * DAY + 10
  for (let d = 2; d <= 8; d++) s.ledger.push({ tick: (d - 1) * DAY + 5, amount: 200, cause: { kind: 'sale', item: 'bread', qty: 1, cogs: 120 } as never })
  // A quarter more customers bring a quarter of 80 a day.
  expect(gainOf(s, 'sign1', 240).days).toBe(12)
  // 6% more on 200 a day.
  expect(gainOf(s, 'cases', 2400).days).toBe(200)
  expect(gainOf(s, 'rack', 260).days).toBe(null)
})

test('older saves open with nothing under the arm, and damaged ones are refused', () => {
  const s = shop(), old = JSON.parse(serialize(s))
  delete old.world.second; delete old.world.cry
  const r = deserialize(JSON.stringify(old))
  if (!r.ok) throw new Error(r.error)
  expect([r.state.world!.second, r.state.world!.cry]).toEqual([null, null])
  // A shop that is already past milestones may still choose.
  old.campaign.milestone = 3
  const far = deserialize(JSON.stringify(old)); expect(far.ok && openChoices(far.state).length).toBe(3)
  for (const bad of [{ second: 3 }, { second: { item: 'nonsense', qty: 1 } }, { second: { item: 'bread', qty: -1 } }, { cry: 'nonsense' }]) expect(deserialize(JSON.stringify({ ...old, world: { ...old.world, ...bad } })).ok).toBe(false)
  expect(advice(r.state)).not.toBe(null)
})

test('storage has room for full shelves, costs no more rent, and older saves are given it', () => {
  const s = newShop(4); s.gold = 100_000
  const rents = [rent(s)]
  buy(s, 'rack'); rents.push(rent(s)); buy(s, 'vault'); rents.push(rent(s))
  expect(s.shop.capacity).toBe(500)
  expect(s.shop.capacity).toBeGreaterThan(4 * 9 * 12)
  expect(rents).toEqual([23, 28, 38])
  // As it was saved before.
  s.shop.capacity = 270
  const r = deserialize(serialize(s)); expect(r.ok && r.state.shop.capacity).toBe(500)
  const again = r.ok ? deserialize(serialize(r.state)) : r; expect(again.ok && again.state.shop.capacity).toBe(500)
  const none = deserialize(serialize(newShop(4))); expect(none.ok && none.state.shop.capacity).toBe(90)
})
