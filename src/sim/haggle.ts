import { byId, isItem } from './catalog'
import { NAMES } from './clerks'
import { sell } from './customers'
import { post } from './ledger'
import { log } from './log'
import { marketPrice, recordTrade } from './market'
import { between, pick, rand, randInt } from './rng'
import { floorPrice, MAX_PRICE } from './rules'
import { clamp, nextId } from './state'
import { addStock, available, avgCost, release, reserve, space } from './stock'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'

export const PERSONALITIES = ['hurried', 'proud', 'thrifty', 'friendly'] as const
export type Personality = (typeof PERSONALITIES)[number]
export interface Haggle {
  id: string
  side: 'sell' | 'buy'
  customer: string
  personality: Personality
  item: string
  bundle?: string
  offer: number
  patience: number
  clue: string
  reply: string
  /** Hidden limit: the most a buyer pays, or the least a seller takes. */
  maxPrice: number
  clerkPrice: number
  endsAt: number
}
export interface HaggleResult { id: string; tick: number; side: 'sell' | 'buy'; customer: string; item: string; price: number; best: number; clerkPrice: number; byPlayer: boolean }
export type HaggleCommand =
  | { type: 'haggleCounter'; id: string; price: number }
  | { type: 'haggleQuality'; id: string }
  | { type: 'haggleBundle'; id: string; item: string }
  | { type: 'haggleRefuse'; id: string }

interface Traits { limit: number; patience: [number, number]; quality: number; bundle: number; accept: number; clues: [string, string] }
const TRAITS: Record<Personality, Traits> = {
  hurried: { limit: 1.27, patience: [1, 2], quality: -0.04, bundle: 0.55, accept: 0.75, clues: ['Keeps glancing at the door', 'Their caravan leaves within the hour'] },
  proud: { limit: 1.14, patience: [2, 3], quality: 0.13, bundle: 0.5, accept: 0.4, clues: ['Wears their guild badge high', 'Mentions their famous patron twice'] },
  thrifty: { limit: 1.03, patience: [2, 3], quality: 0.01, bundle: 1.15, accept: 0.35, clues: ['Counts their coins before speaking', 'Asks what else is on sale'] },
  friendly: { limit: 1.13, patience: [3, 3], quality: 0.05, bundle: 1.05, accept: 0.6, clues: ['Asks how business is going', 'Remembers your name'] },
}

const roundUpTo = (h: Haggle, x: number) => (h.side === 'sell' ? Math.min(h.maxPrice, Math.round(x)) : Math.max(h.maxPrice, Math.round(x)))

/** The price a clerk reaches, or 0 when no deal is possible. */
export function clerkResult(s: GameState, h: Haggle): number {
  const skill = s.clerks.reduce((a, k) => Math.max(a, k.skill), 0)
  const price = Math.round(h.offer + (h.maxPrice - h.offer) * (0.3 + 0.25 * skill))
  if (h.side === 'buy') return price
  const floor = floorPrice(s, h.item)
  return floor > h.maxPrice ? 0 : Math.max(floor, price)
}

export function startHaggle(s: GameState, item: string, side: 'sell' | 'buy' = 'sell'): Haggle | null {
  if (side === 'sell' && !reserve(s, item, 1)) return null
  const personality = pick(s, PERSONALITIES)
  const t = TRAITS[personality]
  const market = marketPrice(s, item)
  const mood = between(s, -0.12, 0.12)
  const maxPrice = Math.max(2, Math.round(market * (side === 'sell' ? t.limit + mood : 1.62 - t.limit * 0.85 + mood)))
  const gap = between(s, 0.16, 0.26)
  const h: Haggle = {
    id: nextId(s, 'h'), side, customer: pick(s, NAMES), personality, item,
    offer: Math.max(1, Math.round(maxPrice * (side === 'sell' ? 1 - gap : 1 + gap))),
    patience: randInt(s, ...t.patience), clue: pick(s, t.clues), reply: '', maxPrice, clerkPrice: 0,
    endsAt: s.tick + randInt(s, 90, 170),
  }
  h.reply = side === 'sell' ? `I'll give you ${h.offer} for it.` : `It's yours for ${h.offer}.`
  h.clerkPrice = clerkResult(s, h)
  s.haggles.push(h)
  return h
}

function close(s: GameState, h: Haggle, price: number, byPlayer: boolean): void {
  s.haggles = s.haggles.filter(x => x !== h)
  if (h.side === 'sell') release(s, h.item, 1)
  if (h.bundle) release(s, h.bundle, 1)
  const name = byId(h.item).name
  s.haggleResults.push({ id: h.id, tick: s.tick, side: h.side, customer: h.customer, item: h.item, price, best: h.maxPrice, clerkPrice: h.clerkPrice, byPlayer })
  if (s.haggleResults.length > 100) s.haggleResults.shift()
  if (!price) {
    if (byPlayer) log(s, 'info', `No deal with ${h.customer} over ${name}`)
    return
  }
  const who = byPlayer ? 'You' : 'A clerk'
  if (h.side === 'buy') {
    post(s, -price, { kind: 'haggleBuy', item: h.item, qty: 1, ref: h.id, note: `${who} bought ${name} from ${h.customer}` })
    addStock(s, h.item, 1, price)
    recordTrade(s, h.item, -1)
    log(s, 'info', `Bought ${name} from ${h.customer}`, -price)
    return
  }
  let main = price
  if (h.bundle) {
    const a = marketPrice(s, h.item), b = marketPrice(s, h.bundle)
    const share = Math.round((price * b) / (a + b))
    main = price - share
    sell(s, h.bundle, 1, share, { kind: 'haggle', ref: h.id, note: `${byId(h.bundle).name} added to a deal with ${h.customer}` })
  }
  sell(s, h.item, 1, main, { kind: 'haggle', ref: h.id, note: `${who} sold ${name} to ${h.customer}` })
  log(s, 'good', `${who} sold ${name}${h.bundle ? ` and ${byId(h.bundle).name}` : ''} to ${h.customer}`, price)
}

/** Uses up patience. When it runs out a buyer settles at their last offer; a seller leaves, so gold is never spent unasked. */
function spend(s: GameState, h: Haggle, reply: string): Result {
  h.patience--
  h.reply = reply
  if (h.patience <= 0) {
    close(s, h, h.side === 'sell' && h.offer >= avgCost(s, h.item) ? h.offer : 0, true)
  }
  return OK
}

export function applyHaggle(s: GameState, c: HaggleCommand): Result {
  const h = s.haggles.find(x => x.id === c.id && x.endsAt > s.tick)
  if (!h) return fail('That customer has already left.')
  const t = TRAITS[h.personality]
  const selling = h.side === 'sell'
  switch (c.type) {
    case 'haggleRefuse':
      close(s, h, 0, true)
      return OK
    case 'haggleCounter': {
      const price = wholeNumber(c.price, 1, MAX_PRICE)
      if (price === null) return fail('Price must be a whole number of 1 or more.')
      if (!selling && price > s.gold) return fail('Not enough gold.')
      if (!selling && space(s) < 1) return fail('No space left in storage.')
      const generous = selling ? price <= h.offer : price >= h.offer
      const within = selling ? price <= h.maxPrice : price >= h.maxPrice
      const slack = Math.abs(h.maxPrice - price) / h.maxPrice
      if (generous || (within && rand(s) < t.accept + slack * 4)) {
        close(s, h, price, true)
        return OK
      }
      h.patience--
      if (h.patience <= 0) {
        // The last word: a fair price is taken, an unfair one ends the talk.
        close(s, h, within && rand(s) < 0.75 ? price : 0, true)
        return OK
      }
      const far = Math.abs(price - h.maxPrice) / h.maxPrice > 0.2 && !within
      h.offer = roundUpTo(h, h.offer + (h.maxPrice - h.offer) * (far ? 0.1 : 0.4))
      h.reply = far ? `You must be joking. ${h.offer}.` : `Let's say ${h.offer}.`
      return OK
    }
    case 'haggleQuality': {
      const shift = selling ? 1 + t.quality : 1 - t.quality * 0.7
      h.maxPrice = Math.max(1, Math.round(h.maxPrice * shift))
      h.offer = t.quality > 0.03 ? roundUpTo(h, h.offer + (h.maxPrice - h.offer) * 0.5) : roundUpTo(h, h.offer)
      return spend(s, h, t.quality > 0.1 ? `A fair point. ${h.offer}, then.` : t.quality > 0.03 ? `I suppose so. ${h.offer}.` : `I have eyes. Still ${h.offer}.`)
    }
    case 'haggleBundle': {
      if (!selling) return fail('You can only add items when selling.')
      if (h.bundle) return fail('You already added an item.')
      if (!isItem(c.item)) return fail('Unknown item.')
      if (marketPrice(s, c.item) > marketPrice(s, h.item)) return fail('Add something cheaper than the main item.')
      if (available(s, c.item) < 1 || !reserve(s, c.item, 1)) return fail('You have none of those to spare.')
      h.bundle = c.item
      const extra = marketPrice(s, c.item) * t.bundle
      h.maxPrice += Math.round(extra)
      h.clerkPrice += marketPrice(s, c.item)
      h.offer = roundUpTo(h, h.offer + extra * 0.95 + (h.maxPrice - extra - h.offer) * clamp(t.bundle - 0.7, 0, 0.5))
      return spend(s, h, t.bundle > 1 ? `Now that is a bargain. ${h.offer} for both.` : `${h.offer} for the pair.`)
    }
  }
}

export function tickHaggles(s: GameState): void {
  for (const h of s.haggles.filter(x => x.endsAt <= s.tick)) {
    if (h.side === 'sell') h.clerkPrice = clerkResult(s, h)
    close(s, h, h.side === 'sell' ? h.clerkPrice : 0, false)
  }
}
