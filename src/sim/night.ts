import { byId, CATEGORIES, type Category, isItem, ITEMS } from './catalog'
import { CLASSES, type ClassId } from './classes'
import { dailyBills } from './costs'
import { sell } from './customers'
import { NIGHT_STALL, type Point } from './layout'
import { post } from './ledger'
import { log } from './log'
import { marketPrice } from './market'
import { rand, randInt } from './rng'
import { clamp, DAY, dayOf } from './state'
import { avgCost, release, reserve } from './stock'
import { relicGives, relicNight } from './relics'
import { core, perk } from './stars'
import { reach } from './trials'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'
import { inStore, type Pile, tidy } from './world'

/** Every seventh evening strangers fill the street, and you can rent a stall among the others. */
export const NIGHT = {
  every: 7,
  /** Minutes after eight in the morning: from 16:30 to 19:30. */
  opens: 510, closes: 690,
  /** When a standing order rents and fills the stall. */
  ready: 480,
  /** The most units you may bring in one evening. */
  room: 20,
  /** How many people fit before the stall. */
  places: 4,
  /** Strangers who look your way each minute. */
  crowd: 0.24,
  /** Minutes someone waits before giving up, and before the goblin turns to them. */
  patience: 22, slow: 8,
  /** Minutes the goblin needs between two sales, and what it keeps of each. */
  hand: 6, cut: 0.1,
  /** Each sale of your own in a row adds this much to the next, up to the most. */
  buzz: 0.01, most: 0.25,
  /** What strangers accept, as a share of the market price, and how much more for what they came for. */
  willing: 1.42, keen: 0.13, spread: 0.08,
}
/** What a stranger has to spend, middle of all, for each debt milestone reached. */
const PURSES = [45, 75, 140, 230, 340, 480]
const RENTS = [30, 50, 90, 150, 240, 350]

export interface NightPile extends Pile { /** Extra worth of the well made ones among them. */ fine: number[] }
export interface NightBuyer {
  id: number; look: number; who: ClassId; soft: boolean
  item: string; qty: number; unit: number; fine: number[]
  place: number
  state: 'coming' | 'waiting' | 'leaving'
  path: Point[]; t0: number; t1: number
  /** When they lose patience, or are gone. */
  until: number
  mood: 'none' | 'happy' | 'cross'
}
export interface NightSale { item: string; qty: number; earned: number; cost: number }
/** Why strangers walked on: nothing they were after, too dear, not enough gold with them, no room, or tired of waiting. */
export interface NightMissed { none: number; dear: number; poor: number; full: number; tired: number }
export interface NightStall {
  day: number; rent: number; rng: number; count: number
  goods: NightPile[]; buyers: NightBuyer[]; sold: NightSale[]
  /** When the goblin is free again. */
  hand: number
  /** Your own sales in a row, and the most tonight. */
  rush: number; top: number
  mine: number; theirs: number
  missed: NightMissed
  /** The lowest markup asked since it opened, and goods taken off again since then. */
  low?: number
  back?: number
}
export interface NightResult { day: number; rent: number; sold: NightSale[]; earned: number; cost: number; profit: number; left: number; top: number; mine: number; theirs: number; missed: NightMissed; /** The best profit before this evening. */ before: number | null }
export interface Night {
  /** Percent over the market price. */
  markup: number
  /** Rent and fill the stall every time without being asked. */
  auto: boolean
  stall: NightStall | null
  past: NightResult[]
  best: { day: number; profit: number } | null
  /** Evenings you have had a stall. */
  held: number
}
export type NightCommand =
  | { type: 'rentNight' } | { type: 'fillNight' } | { type: 'sellNight' }
  | { type: 'stockNight'; item: string; qty: number }
  | { type: 'unstockNight'; item: string }
  | { type: 'setNightPrice'; percent: number }
  | { type: 'setNightAuto'; on: boolean }

export const newNight = (): Night => ({ markup: 35, auto: false, stall: null, past: [], best: null, held: 0 })

export const isMarketDay = (day: number) => day % NIGHT.every === 0
/** The day of the next market, today's included while it lasts. */
export const nextMarket = (s: GameState) => { const day = dayOf(s.tick), d = Math.ceil(day / NIGHT.every) * NIGHT.every; return d === day && s.tick % DAY >= NIGHT.closes ? d + NIGHT.every : d }
export type Phase = 'none' | 'before' | 'open' | 'over'
export function phase(s: GameState): Phase {
  const t = s.tick % DAY
  return !isMarketDay(dayOf(s.tick)) ? 'none' : t < NIGHT.opens ? 'before' : t < NIGHT.closes ? 'open' : 'over'
}

/** What most strangers come for that evening. The same for a game whatever you do, so it can be known ahead. */
export function sought(s: Pick<GameState, 'seed'>, day: number): Category[] {
  const dice = { rng: (s.seed * 24593 + day * 1572869) | 0 }
  // Curios are hard to come by at first, so they are never the only thing.
  const first = CATEGORIES.filter(c => c !== 'curios'), a = first[randInt(dice, 0, first.length - 1)], rest = CATEGORIES.filter(c => c !== a)
  return [a, rest[randInt(dice, 0, rest.length - 1)]]
}
const keen = (s: GameState, item: string) => sought(s, nextMarket(s)).includes(byId(item).category)

export const nightRent = (s: GameState) => RENTS[clamp(s.campaign.milestone, 0, 5)]
const purse = (s: GameState) => PURSES[clamp(s.campaign.milestone, 0, 5)] * (s.upgrades.includes('lamps') ? 1.2 : 1) * (s.upgrades.includes('lanterns') ? 1.3 : 1)
/** How many goods a stall may be brought in one evening. */
export const stallRoom = (s: GameState) => NIGHT.room + (s.upgrades.includes('lanterns') ? 15 : 0) + perk(s.world, 'cart') + relicGives(s.world, 'mask')
const WIDE = 0.4
/** What the middle half of them carry. */
export const purses = (s: GameState): [number, number] => [Math.round(purse(s) * 3 ** -WIDE), Math.round(purse(s) * 3 ** WIDE)]
/** What a plain one costs at your stall. */
export const nightPrice = (s: GameState, item: string) => Math.max(1, Math.round(marketPrice(s, item) * (1 + s.world!.night.markup / 100)))
/** The share of those after something like it who would accept the price and have the gold. */
export function nightTakers(s: GameState, item: string): number {
  const unit = nightPrice(s, item), agree = 1 / (1 + Math.exp((unit / marketPrice(s, item) - NIGHT.willing - (keen(s, item) ? NIGHT.keen : 0)) / NIGHT.spread))
  return agree / (1 + (unit / purse(s)) ** (1 / WIDE))
}

const count = (piles: Pile[]) => piles.reduce((a, p) => a + p.qty, 0)
export const onStall = (t: NightStall) => count(t.goods)
/** How many more units may still be brought tonight. */
export const nightRoom = (s: GameState, t: NightStall) => stallRoom(s) - onStall(t) - count(t.sold) - count(t.buyers.filter(b => b.state !== 'leaving'))
/** What can be carried over: whatever is in the storeroom or stands in crates. Shelves are left alone. */
export const spare = (s: GameState, item: string) => Math.max(0, inStore(s, item)) + s.world!.crates.reduce((a, c) => a + (c.item === item ? c.qty : 0), 0)
/** The share of its price each sale in a row adds. */
export const buzz = (s: GameState, t: NightStall) => Math.min(mostBuzz(s), t.rush * NIGHT.buzz)
export const mostBuzz = (s: GameState) => NIGHT.most + core(s.world, 'street')
export const waitingAt = (t: NightStall | null) => t?.buyers.filter(b => b.state === 'waiting') ?? []

/** Goods on the stall stay in your stock, set aside, so that nothing else can use them. */
function bring(s: GameState, t: NightStall, item: string, qty: number): void {
  const w = s.world!
  let short = qty - Math.max(0, inStore(s, item))
  for (const c of w.crates) if (short > 0 && c.item === item) { const n = Math.min(short, c.qty); c.qty -= n; short -= n }
  tidy(w)
  reserve(s, item, qty)
  let p = t.goods.find(x => x.item === item)
  if (!p) t.goods.push((p = { item, qty: 0, fine: [] }))
  p.qty += qty
  p.fine.push(...(w.fine[item]?.splice(0, qty) ?? []))
}
function takeBack(s: GameState, item: string, qty: number, fine: number[]): void {
  release(s, item, qty)
  if (fine.length) (s.world!.fine[item] ??= []).push(...fine)
}

function rentStall(s: GameState): Result {
  const p = phase(s), n = s.world!.night, rent = nightRent(s)
  if (p === 'none') return fail(`The next night market is on day ${nextMarket(s)}.`)
  if (p === 'over') return fail('The night market is over.')
  if (n.stall) return fail('You already have a stall tonight.')
  if (rent > s.gold) return fail('Not enough gold.')
  post(s, -rent, { kind: 'nightRent', note: 'Stall at the night market' })
  const day = dayOf(s.tick)
  n.stall = { day, rent, rng: (s.seed * 6151 + day * 3145739) | 0, count: 0, goods: [], buyers: [], sold: [], hand: 0, rush: 0, top: 0, mine: 0, theirs: 0, missed: { none: 0, dear: 0, poor: 0, full: 0, tired: 0 } }
  log(s, 'info', 'Rented a stall at the night market', -rent)
  return OK
}

/** Brings what should earn the most, a few of each, and leaves the shelves alone. */
function fill(s: GameState, t: NightStall): number {
  const worth = (id: string) => (nightPrice(s, id) - avgCost(s, id)) * nightTakers(s, id) * (keen(s, id) ? 1 : 0.25)
  const best = ITEMS.filter(i => i.id !== 'coal' && spare(s, i.id) > 0 && worth(i.id) > 0).sort((a, b) => worth(b.id) - worth(a.id))
  let brought = 0
  // Twice around: first a few of each, then more of whatever there is.
  for (const each of [4, stallRoom(s)]) for (const i of best) {
    const n = Math.min(each, spare(s, i.id), nightRoom(s, t))
    if (n > 0) { bring(s, t, i.id, n); brought += n }
  }
  return brought
}

/** Who is dealt with next: the one closest to giving up. */
export const nextBuyer = (t: NightStall | null) => waitingAt(t).sort((a, b) => a.until - b.until)[0] as NightBuyer | undefined

function go(s: GameState, b: NightBuyer, ...to: Point[]): void {
  const path: Point[] = [b.path.at(-1)!, ...to], far = path.slice(1).reduce((a, [x, z], i) => a + Math.hypot(x - path[i][0], z - path[i][1]), 0)
  Object.assign(b, { path, t0: s.tick, t1: s.tick + Math.max(1, Math.ceil(far)) })
}
function sendOff(s: GameState, b: NightBuyer, mood: NightBuyer['mood']): void {
  const [x, z] = NIGHT_STALL
  b.state = 'leaving'
  b.mood = mood
  go(s, b, [b.path.at(-1)![0], z - 1.75], [x + (b.id % 2 ? 9 : -9), z - 1.6])
  b.until = b.t1
}

function sale(s: GameState, t: NightStall, b: NightBuyer, mine: boolean): void {
  const total = Math.max(1, Math.round(b.unit * b.qty * (mine ? 1 + buzz(s, t) : 1 - NIGHT.cut))), cost = avgCost(s, b.item) * b.qty, { name } = byId(b.item)
  t.low = Math.min(t.low ?? Infinity, s.world!.night.markup)
  release(s, b.item, b.qty)
  sell(s, b.item, b.qty, total, { kind: 'night', ...(mine ? {} : { clerk: 'stall' }), note: `${mine ? 'You' : 'The stall goblin'} sold ${name} at the night market` })
  let r = t.sold.find(x => x.item === b.item)
  if (!r) t.sold.push((r = { item: b.item, qty: 0, earned: 0, cost: 0 }))
  r.qty += b.qty; r.earned += total; r.cost += cost
  if (mine) { t.mine++; t.rush++; t.top = Math.max(t.top, t.rush) } else { t.theirs++; t.rush = 0 }
  log(s, 'sale', `Night market: ${name}${b.qty > 1 ? ` x${b.qty}` : ''}`, total)
  sendOff(s, b, 'happy')
}

function stranger(s: GameState, t: NightStall): void {
  const hot = sought(s, t.day), rest = CATEGORIES.filter(c => !hot.includes(c)), r = rand(t)
  const want = r < 0.72 ? hot[Math.floor(r / 0.36)] : rest[Math.min(rest.length - 1, Math.floor(((r - 0.72) / 0.28) * rest.length))]
  const odds = (u: number) => u / (1 - u), a = clamp(rand(t), 0.001, 0.999), c = clamp(rand(t), 0.001, 0.999)
  const gold = purse(s) * odds(a) ** WIDE, limit = NIGHT.willing + (hot.includes(want) ? NIGHT.keen : 0) + NIGHT.spread * Math.log(odds(c))
  const shown = t.goods.filter(p => p.qty > 0 && byId(p.item).category === want)
  if (!shown.length) { t.missed.none++; return }
  const fair = shown.filter(p => nightPrice(s, p.item) <= marketPrice(s, p.item) * limit)
  if (!fair.length) { t.missed.dear++; return }
  const can = fair.filter(p => nightPrice(s, p.item) <= gold)
  if (!can.length) { t.missed.poor++; return }
  const taken = new Set(t.buyers.filter(b => b.state !== 'leaving').map(b => b.place)), place = [1, 2, 0, 3].find(i => !taken.has(i))
  if (place === undefined) { t.missed.full++; return }
  const p = can[randInt(t, 0, can.length - 1)], unit = nightPrice(s, p.item)
  const qty = Math.min(p.qty, Math.floor(gold / unit), byId(p.item).basePrice < 32 ? randInt(t, 1, 3) : 1), fine = p.fine.splice(0, qty)
  p.qty -= qty
  const [x, z] = NIGHT_STALL, side = rand(t) < 0.5 ? -9 : 9
  const b: NightBuyer = {
    id: ++t.count, look: randInt(t, 0, 99_999), who: CLASSES[randInt(t, 0, CLASSES.length - 1)], soft: rand(t) < 0.5, item: p.item, qty, unit: Math.round(unit * (1 + fine.reduce((a, f) => a + f, 0) / qty)), fine, place,
    state: 'coming', path: [[x + side, z - 1.6]], t0: s.tick, t1: s.tick, until: 0, mood: 'none',
  }
  go(s, b, [x + (place - 1.5) * 0.72, z - 1.5], nightSpot(place))
  b.until = b.t1 + NIGHT.patience
  t.buyers.push(b)
}
/** Where they stand before the stall. */
export const nightSpot = (place: number): Point => [NIGHT_STALL[0] + (place - 1.5) * 0.72, NIGHT_STALL[1] - 0.98]

function finish(s: GameState, t: NightStall): void {
  const n = s.world!.night
  // Whoever still stands there is served before the lanterns go out.
  for (const b of t.buyers.filter(x => x.state !== 'leaving')) sale(s, t, b, false)
  const left = onStall(t), earned = t.sold.reduce((a, r) => a + r.earned, 0), cost = Math.round(t.sold.reduce((a, r) => a + r.cost, 0)), profit = earned - cost - t.rent
  for (const p of t.goods) takeBack(s, p.item, p.qty, p.fine)
  if (!left && !t.back) {
    if (t.sold.length >= 20) reach(s, 'wonders')
    if (count(t.sold) >= 20 && (t.low ?? 0) >= 50) reach(s, 'robbery')
  }
  if (left && !t.sold.length) reach(s, 'freenight')
  n.past.push({ day: t.day, rent: t.rent, sold: t.sold, earned, cost, profit, left, top: t.top, mine: t.mine, theirs: t.theirs, missed: t.missed, before: n.best?.profit ?? null })
  if (n.past.length > 12) n.past.shift()
  if (!n.best || profit > n.best.profit) n.best = { day: t.day, profit }
  n.held++
  relicNight(s, count(t.sold))
  n.stall = null
  log(s, profit >= 0 ? 'good' : 'bad', `The night market is over. ${count(t.sold)} sold${left ? `, ${left} back in the storeroom` : ''}. Profit`, profit)
}

export function tickNight(s: GameState): void {
  const n = s.world!.night, now = s.tick % DAY
  if (!isMarketDay(dayOf(s.tick))) {
    if (now === 0 && isMarketDay(dayOf(s.tick) + 1)) log(s, 'info', `Night market tomorrow evening. They come for ${sought(s, dayOf(s.tick) + 1).join(' and ')}`)
    return
  }
  if (now === NIGHT.ready && n.auto) {
    const worthIt = ITEMS.reduce((a, i) => a + (i.id === 'coal' ? 0 : spare(s, i.id)), 0) >= 4
    if (!n.stall && worthIt && s.gold >= nightRent(s) + dailyBills(s)) rentStall(s)
    if (n.stall && !n.stall.goods.length) fill(s, n.stall)
  }
  if (now === NIGHT.opens) log(s, 'good', n.stall ? 'The night market opens. Strangers are coming to your stall' : 'The night market opens down the street')
  const t = n.stall
  if (!t) return
  if (now >= NIGHT.closes) return finish(s, t)
  if (now < NIGHT.opens) return
  t.low = Math.min(t.low ?? Infinity, n.markup)
  // The last ones set out a little before the end.
  if (now < NIGHT.closes - 14 && rand(t) < NIGHT.crowd) stranger(s, t)
  for (const b of t.buyers) {
    if (s.tick < b.t1) continue
    if (b.state === 'coming') b.state = 'waiting'
    if (b.state === 'waiting' && s.tick >= b.until) {
      const p = t.goods.find(x => x.item === b.item)
      if (p) { p.qty += b.qty; p.fine.push(...b.fine) } else t.goods.push({ item: b.item, qty: b.qty, fine: b.fine })
      t.missed.tired++
      t.rush = 0
      sendOff(s, b, 'cross')
    }
  }
  t.buyers = t.buyers.filter(b => b.state !== 'leaving' || s.tick < b.until)
  const b = nextBuyer(t)
  if (b && s.tick >= t.hand && s.tick - b.t1 >= NIGHT.slow) { sale(s, t, b, false); t.hand = s.tick + NIGHT.hand }
}

export function applyNight(s: GameState, c: NightCommand): Result {
  const n = s.world!.night, t = n.stall
  if (c.type === 'rentNight') return rentStall(s)
  if (c.type === 'setNightAuto') { n.auto = !!c.on; return OK }
  if (c.type === 'setNightPrice') {
    const x = wholeNumber(c.percent, 0, 150)
    if (x === null) return fail('Choose a whole number from 0 to 150.')
    n.markup = x
    return OK
  }
  if (!t) return fail('Rent a stall first.')
  if (c.type === 'sellNight') {
    const b = nextBuyer(t)
    if (!b) return fail('Nobody is waiting at your stall.')
    sale(s, t, b, true)
    return OK
  }
  if (c.type === 'fillNight') return nightRoom(s, t) <= 0 ? fail('The stall is full.') : fill(s, t) ? OK : fail('There is nothing in the storeroom worth bringing.')
  if (!isItem(c.item)) return fail('Unknown item.')
  if (c.type === 'unstockNight') {
    const p = t.goods.find(x => x.item === c.item)
    if (!p) return fail('That is not on your stall.')
    takeBack(s, p.item, p.qty, p.fine)
    if (s.tick % DAY >= NIGHT.opens) t.back = (t.back ?? 0) + p.qty
    t.goods = t.goods.filter(x => x !== p)
    return OK
  }
  const qty = wholeNumber(c.qty, 1, stallRoom(s))
  if (qty === null) return fail(`Quantity must be a whole number from 1 to ${stallRoom(s)}.`)
  if (qty > nightRoom(s, t)) return fail(`You may bring ${Math.max(0, nightRoom(s, t))} more tonight.`)
  if (qty > spare(s, c.item)) return fail('There is not that much in the storeroom or the yard.')
  bring(s, t, c.item, qty)
  return OK
}

/** What the crier says about it. */
export function nightNews(s: GameState): { title: string; text: string; tip: string } | null {
  const day = dayOf(s.tick), kinds = (d: number) => sought(s, d).join(' and ')
  if (isMarketDay(day)) return { title: 'Night market tonight', text: `Stalls and strangers fill the street from 16:30 to 19:30. Most come for ${kinds(day)}.`, tip: 'Rent a stall across from the price board, or on the Market page.' }
  return isMarketDay(day + 1) ? { title: 'Tomorrow: night market', text: `Strangers with full purses, most of them after ${kinds(day + 1)}.`, tip: 'Keep some of that in the storeroom. They pay well above the market price.' } : null
}

const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x), whole = (x: unknown) => Number.isInteger(x) && (x as number) >= 0
const list = (x: unknown, ok: (v: any) => boolean) => Array.isArray(x) && x.every(ok), some = (x: any) => typeof x === 'object' && x !== null
const goodsFit = (p: any) => some(p) && isItem(p.item) && whole(p.qty) && list(p.fine, num), saleFits = (r: any) => some(r) && isItem(r.item) && [r.qty, r.earned, r.cost].every(num)
const missedFits = (m: any) => some(m) && [m.none, m.dear, m.poor, m.full, m.tired].every(num)
const buyerFits = (b: any) => goodsFit(b) && [b.id, b.look, b.unit, b.place, b.t0, b.t1, b.until].every(num) && CLASSES.includes(b.who) && ['coming', 'waiting', 'leaving'].includes(b.state) && list(b.path, p => Array.isArray(p) && p.length === 2 && p.every(num)) && b.path.length > 0
const stallFits = (t: any) => some(t) && [t.day, t.rent, t.rng, t.count, t.hand, t.rush, t.top, t.mine, t.theirs].every(num) && list(t.goods, goodsFit) && list(t.buyers, buyerFits) && list(t.sold, saleFits) && missedFits(t.missed) && [t.low, t.back].every(x => x === undefined || num(x))
const resultFits = (r: any) => some(r) && [r.day, r.rent, r.earned, r.cost, r.profit, r.left, r.top, r.mine, r.theirs].every(num) && list(r.sold, saleFits) && missedFits(r.missed) && (r.before === null || num(r.before))
export const nightFits = (n: any): boolean => some(n) && whole(n.markup) && typeof n.auto === 'boolean' && whole(n.held) && (n.best === null || (some(n.best) && [n.best.day, n.best.profit].every(num))) && list(n.past, resultFits) && (n.stall === null || stallFits(n.stall))
