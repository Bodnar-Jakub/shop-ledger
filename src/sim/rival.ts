import { byId, CATEGORIES, type Category, ITEMS } from './catalog'
import { classOf, madeFor, ONLY, suits, TRADES } from './classes'
import { FOLK, hash, regardOf } from './folk'
import { post } from './ledger'
import { log } from './log'
import { marketPrice, recordTrade, WHOLESALE } from './market'
import { between, pick, rand, randInt } from './rng'
import { listPrice } from './rules'
import { clamp, DAY, dayOf } from './state'
import { perk } from './stars'
import { reach, step } from './trials'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'
import { onShelves } from './world'
import { freeSpace } from './yard'

/** The shop down the street, and the market stalls between. */
export const RIVAL = {
  name: 'The Crooked Coin', keeper: 'Silas Crook',
  /** The first day it can open, and the first day of the stalls. */
  opens: 8, stalls: 3,
  /** How much a sale takes off, and how far below you they aim. */
  sale: 0.15, under: 0.05,
  /** Below this purse they can no longer afford to undercut anyone. */
  poor: 300, rich: 6000,
}
export const STALLS: { name: string; keeper: string; kinds: Category[] }[] = [
  { name: 'The barrow', keeper: 'Old Marta', kinds: ['food', 'materials'] },
  { name: 'The iron stall', keeper: 'Dov', kinds: ['weapons', 'armor'] },
  { name: 'The odd stall', keeper: 'Whisper', kinds: ['potions', 'curios'] },
]

export interface Bargain { item: string; price: number; left: number }
export interface Rival {
  /** The day it opens. */
  opens: number
  /** What they ask, as a share of the market price, before any sale. */
  asks: Record<Category, number>
  /** Today's price tags. They are written each morning. */
  tags: Record<string, number>
  sale: { kind: Category; from: number; until: number } | null
  purse: number
  /** The townspeople who shop there and no longer come to you. */
  won: string[]
  /** Those who came back and have not said so yet. */
  back: string[]
  /** How many townspeople they had each day, newest last. */
  history: number[]
  /** What you last read on their board. */
  seen: { day: number; tags: Record<string, number>; sale: Category | null } | null
  /** Kinds of goods whose markup follows theirs, and the lowest markup it may follow to. */
  follow: Category[]
  floor: number
  /** Your own markups for those, put back once you stop following. */
  usual: Partial<Record<Category, number>>
  /** The tick you bought them out. */
  bought: number | null
  stalls: Bargain[]
  /** Pieces bought at the stalls so far. */
  haul: number
}
const each = (n: number) => Object.fromEntries(CATEGORIES.map(c => [c, n])) as Record<Category, number>
/** An older game hears of them first, and has a few days to prepare. */
export const newRival = (day = 1): Rival => ({ opens: Math.max(RIVAL.opens, day + 3), asks: each(1), tags: {}, sale: null, purse: 2000, won: [], back: [], history: [], seen: null, follow: [], floor: -5, usual: {}, bought: null, stalls: [], haul: 0 })

export type RivalCommand =
  | { type: 'readPrices' }
  | { type: 'buyStall'; stall: number; qty: number }
  | { type: 'buyOut' }
  | { type: 'handBack' }
  | { type: 'setFollow'; category: Category; on: boolean }
  | { type: 'setFollowFloor'; percent: number }

const of = (s: GameState) => s.world!.rival
export const rivalOpen = (s: GameState) => of(s).bought === null && dayOf(s.tick) >= of(s).opens
/** They sell plain goods only: nothing made for one class, and nothing very dear. */
export const theySell = (id: string) => !ONLY[id] && byId(id).basePrice <= 110
/** Their price today, or nothing when they do not sell it. */
export const theirPrice = (s: GameState, id: string): number | undefined => (rivalOpen(s) ? of(s).tags[id] : undefined)
const saleOn = (s: GameState, c: Category) => { const { sale } = of(s); return !!sale && sale.kind === c && s.tick >= sale.from && s.tick < sale.until }
const theirs = (s: GameState, c: Category) => of(s).asks[c] * (saleOn(s, c) ? 1 - RIVAL.sale : 1)
/** The share of the town that still comes to you. */
export const loyal = (s: GameState) => 1 - of(s).won.length / FOLK.length

/** What you ask for one kind of goods, as a share of the market price. Only goods both of you sell can be compared. */
export function yours(s: GameState, c: Category): number {
  const all = ITEMS.filter(i => i.category === c && theySell(i.id) && onShelves(s, i.id) > 0)
  return all.length ? all.reduce((a, i) => a + listPrice(s, i.id) / marketPrice(s, i.id), 0) / all.length : 1 + s.rules.markup[c] / 100
}

/** What pulls someone to the other shop, as shares that add up. Above zero is bad for you. */
export function pulls(s: GameState, name: string, asked = Object.fromEntries(CATEGORIES.map(c => [c, yours(s, c)]))): { price: number; goods: number; liking: number; fame: number } {
  const who = classOf(s, name), { wants } = TRADES[who]
  let price = 0, goods = 0
  for (const c of CATEGORIES) {
    price += 1.6 * wants[c] * (asked[c] - theirs(s, c))
    // An empty shelf sends people elsewhere.
    if (!ITEMS.some(i => i.category === c && suits(who, i.id) && onShelves(s, i.id) > 0)) goods += wants[c] * 0.12
  }
  // Nobody else in town has goods made for them.
  if (madeFor(who).some(i => onShelves(s, i) > 0)) goods -= 0.06
  return { price, goods, liking: -0.035 * regardOf(s, name), fame: -0.0008 * (s.reputation - 50) }
}

/** People change shops slowly: a few a day at most, those with the most reason first. */
function sway(s: GameState): void {
  const r = of(s), day = dayOf(s.tick), asked = Object.fromEntries(CATEGORIES.map(c => [c, yours(s, c)]))
  // A new shop has to make its name first.
  const known = Math.min(1, (day - r.opens + 1) / 12), here = new Set(r.won)
  const all = FOLK.map(name => {
    const p = pulls(s, name, asked)
    return { name, by: clamp(0.12 + p.price + p.goods + p.liking + p.fame, 0, 0.4) * known - hash(`${s.seed} ${name} loyal`) / 2 ** 32 }
  })
  const gone = all.filter(x => !here.has(x.name) && x.by > 0).sort((a, b) => b.by - a.by).slice(0, 3).map(x => x.name)
  const back = all.filter(x => here.has(x.name) && x.by < -0.02).sort((a, b) => a.by - b.by).slice(0, 3).map(x => x.name)
  r.won = [...r.won.filter(n => !back.includes(n)), ...gone]
  r.back = [...r.back.filter(n => !gone.includes(n)), ...back]
  for (const _ of back) step(s, 'winback', 10)
  if (gone.length) log(s, 'bad', `${listed(gone)} now ${gone.length === 1 ? 'shops' : 'shop'} at ${RIVAL.name}`)
  if (back.length) log(s, 'good', `${listed(back)} ${back.length === 1 ? 'is' : 'are'} back from ${RIVAL.name}`)
}
const listed = (all: string[]) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0])

/** How they are doing, as anyone can see from the street. */
export const fortune = (s: GameState): string => { const { purse } = of(s); return purse <= RIVAL.poor ? 'nearly broke' : purse < 1500 ? 'struggling' : purse < 3500 ? 'getting by' : 'doing well' }
/** What Silas wants for the shop. A poor shop with few customers is cheap. */
export const buyoutPrice = (s: GameState) => Math.round((2500 + of(s).purse + of(s).won.length * 60) / 50) * 50
/** What the shop earns you each night once it is yours. */
export const branchPay = (s: GameState) => Math.round(90 + s.reputation * 1.6)

function look(s: GameState): void {
  const r = of(s)
  r.seen = { day: dayOf(s.tick), tags: { ...r.tags }, sale: CATEGORIES.find(c => saleOn(s, c)) ?? null }
}

const keepBelow = (s: GameState, c: Category) => { s.rules.markup[c] = Math.max(of(s).floor, Math.round((theirs(s, c) - 1) * 100) - 1) }
function unfollow(s: GameState, c: Category): void {
  const r = of(s), was = r.usual[c]
  r.follow = r.follow.filter(x => x !== c)
  delete r.usual[c]
  if (was !== undefined) s.rules.markup[c] = was
}

/** One bargain for each stall. Better goods turn up as your suppliers and your name grow. */
function lay(s: GameState, dice: { rng: number }): void {
  const cap = [30, 65, 110][s.world!.suppliers] + s.campaign.milestone * 60
  of(s).stalls = STALLS.map(({ kinds }) => {
    const all = ITEMS.filter(i => kinds.includes(i.category) && i.basePrice <= cap), good = all.filter(i => i.basePrice >= cap * 0.15)
    const { id } = pick(dice, good.length ? good : all), price = Math.max(1, Math.round(marketPrice(s, id) * WHOLESALE * between(dice, 0.55, 0.75)))
    return { item: id, price, left: clamp(Math.round((cap * between(dice, 0.6, 1)) / price), 2, 12) + perk(s.world, 'early') }
  })
}

/** At the start of each day. Like the news it has its own dice, so nothing you do changes its luck. */
export function rivalDaily(s: GameState): void {
  const r = of(s), day = dayOf(s.tick), dice = { rng: (s.seed * 48271 + day * 1299709) | 0 }
  if (day >= RIVAL.stalls) lay(s, dice)
  if (r.bought !== null) {
    post(s, branchPay(s), { kind: 'branch', note: `Takings from ${RIVAL.name}` })
    log(s, 'good', `${RIVAL.name} sent its takings`, branchPay(s))
    return
  }
  if (day === r.opens - 2) log(s, 'info', `Someone is painting a sign down the street. ${RIVAL.name} opens in two days`)
  if (day < r.opens) return
  if (day === r.opens) {
    for (const c of CATEGORIES) r.asks[c] = between(dice, 0.97, 1.02)
    log(s, 'bad', `${RIVAL.name} opens down the street. ${RIVAL.keeper} has his eye on your customers`)
  } else {
    // What yesterday brought in, less their bills. Someone else pays most of those while the shop is new.
    const margin = CATEGORIES.reduce((a, c) => a + theirs(s, c), 0) / CATEGORIES.length - 0.8
    r.purse = Math.round(clamp(r.purse + r.won.length * 210 * margin - 280 * Math.min(1, (day - r.opens) / 20), 0, RIVAL.rich))
    if (r.purse <= 0) reach(s, 'starve')
    const least = r.purse <= RIVAL.poor ? 1 : 0.92
    for (const c of CATEGORIES) r.asks[c] += clamp(clamp(yours(s, c) - RIVAL.under, least, 1.03) - r.asks[c], -0.02, 0.02)
  }
  if (r.sale && r.sale.until <= s.tick && s.tick - r.sale.until >= 2 * DAY) r.sale = null
  const roll = rand(dice), kind = pick(dice, CATEGORIES), days = randInt(dice, 1, 3)
  if (!r.sale && day > r.opens + 1 && r.purse > RIVAL.poor && roll < 0.35) {
    r.sale = { kind, from: s.tick, until: s.tick + days * DAY }
    log(s, 'bad', `${RIVAL.name} has a sale on ${kind}`)
  }
  r.tags = Object.fromEntries(ITEMS.filter(i => theySell(i.id)).map(i => [i.id, Math.max(1, Math.round(marketPrice(s, i.id) * theirs(s, i.category)))]))
  sway(s)
  r.history.push(r.won.length)
  r.history.splice(0, r.history.length - 60)
  if (!s.upgrades.includes('scout')) return
  look(s)
  for (const c of r.follow) keepBelow(s, c)
}

/** Whether there is something about them to tell this morning. */
export function rivalNews(s: GameState): { title: string; text: string; tip: string } | null {
  const r = of(s), day = dayOf(s.tick), dawn = (day - 1) * DAY
  if (r.bought !== null) return null
  if (day === r.opens - 2) return { title: 'A new sign down the street', text: `${RIVAL.name} opens in two days.`, tip: 'People will compare. Fill your shelves and look at your prices.' }
  if (day === r.opens) return { title: `${RIVAL.name} is open`, text: `${RIVAL.keeper} smiles at everyone who passes.`, tip: 'Walk down the street to the right of your door and read the price board.' }
  return r.sale && r.sale.from === dawn ? { title: `${RIVAL.name}: sale on ${r.sale.kind}`, text: `${Math.round(RIVAL.sale * 100)}% off, until day ${dayOf(r.sale.until)}.`, tip: `Lower your own ${r.sale.kind}, or let them lose money on it.` } : null
}
export const rivalSale = (s: GameState) => { const { sale } = of(s); return sale && rivalOpen(s) && saleOn(s, sale.kind) ? sale : null }

/** How much less someone will pay you, as a share of the market price, because they saw it cheaper there. */
export const knock = (s: GameState, id: string, unit: number) => grudged(s, id, unit, theirPrice(s, id))
/** The same for a price they are thought to ask. */
export function grudged(s: GameState, id: string, unit: number, t: number | undefined): number {
  return t === undefined || t >= unit ? 0 : Math.min(0.05, (0.3 * (unit - t)) / marketPrice(s, id))
}

export function applyRival(s: GameState, c: RivalCommand): Result {
  const r = of(s)
  switch (c.type) {
    case 'readPrices':
      if (!rivalOpen(s)) return fail('There is nothing to read here.')
      look(s)
      return OK
    case 'buyStall': {
      const b = r.stalls[c.stall]
      if (!b || b.left < 1) return fail('Sold out. There will be something else tomorrow.')
      const qty = wholeNumber(c.qty, 1, b.left)
      if (qty === null) return fail(`Choose from 1 to ${b.left}.`)
      if (qty > freeSpace(s)) return fail(`Only ${freeSpace(s)} spaces left in the shop.`)
      if (b.price * qty > s.gold) return fail('Not enough gold.')
      const { name } = byId(b.item)
      post(s, -b.price * qty, { kind: 'restock', item: b.item, qty, note: `Bought ${name} at the market` })
      recordTrade(s, b.item, -qty)
      b.left -= qty
      r.haul += qty
      s.world!.deliveries.push({ item: b.item, qty, unit: b.price, at: s.tick + 15 })
      log(s, 'info', `Bought ${name} x${qty} at the market`, -b.price * qty)
      return OK
    }
    case 'buyOut': {
      if (!rivalOpen(s)) return fail('There is nobody to buy out.')
      const price = buyoutPrice(s)
      if (price > s.gold) return fail('Not enough gold.')
      post(s, -price, { kind: 'upgrade', ref: 'buyout', note: `Bought ${RIVAL.name}` })
      r.back = [...new Set([...r.back, ...r.won])]
      for (const c of r.follow) unfollow(s, c)
      Object.assign(r, { bought: s.tick, won: [], sale: null })
      log(s, 'good', `${RIVAL.name} is yours`, -price)
      return OK
    }
    case 'handBack': {
      if (r.bought === null) return fail('It is not yours to give.')
      for (const c of r.follow) unfollow(s, c)
      Object.assign(r, { ...newRival(dayOf(s.tick)), haul: r.haul, stalls: r.stalls, back: r.back })
      log(s, 'info', `You handed ${RIVAL.name} back to ${RIVAL.keeper}. He opens again on day ${r.opens}`)
      return OK
    }
    case 'setFollow':
      if (!s.upgrades.includes('scout')) return fail('Hire a goblin scout first.')
      if (!CATEGORIES.includes(c.category)) return fail('Unknown category.')
      if (!c.on) unfollow(s, c.category)
      else if (!r.follow.includes(c.category)) {
        r.usual[c.category] = s.rules.markup[c.category]
        r.follow.push(c.category)
        if (rivalOpen(s) && r.seen) keepBelow(s, c.category)
      }
      return OK
    case 'setFollowFloor': {
      const percent = wholeNumber(c.percent, -50, 200)
      if (percent === null) return fail('Markup must be a whole number from -50 to 200.')
      r.floor = percent
      if (rivalOpen(s) && r.seen) for (const k of r.follow) keepBelow(s, k)
      return OK
    }
  }
}

const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x), map = (x: any) => typeof x === 'object' && x !== null && !Array.isArray(x)
const kind = (x: unknown) => CATEGORIES.includes(x as Category), names = (x: any) => Array.isArray(x) && x.every((n: any) => FOLK.includes(n))
const tagsFit = (x: any) => map(x) && Object.entries(x).every(([k, v]) => !!byId(k) && num(v))
export const rivalFits = (r: any): boolean => map(r) && [r.opens, r.purse, r.floor, r.haul].every(num) && map(r.asks) && CATEGORIES.every(c => num(r.asks[c])) && tagsFit(r.tags) && names(r.won) && names(r.back)
  && Array.isArray(r.history) && r.history.every(num) && (r.bought === null || num(r.bought)) && Array.isArray(r.follow) && r.follow.every(kind) && map(r.usual) && Object.entries(r.usual).every(([k, v]) => kind(k) && num(v))
  && (r.sale === null || (map(r.sale) && kind(r.sale.kind) && num(r.sale.from) && num(r.sale.until)))
  && (r.seen === null || (map(r.seen) && num(r.seen.day) && tagsFit(r.seen.tags) && (r.seen.sale === null || kind(r.seen.sale))))
  && Array.isArray(r.stalls) && r.stalls.every((b: any) => map(b) && !!byId(b.item) && num(b.price) && num(b.left))
