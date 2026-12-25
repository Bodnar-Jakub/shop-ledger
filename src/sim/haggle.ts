import { byId, isItem } from './catalog'
import { type ClassId, onlyFor, suits } from './classes'
import { NAMES } from './clerks'
import { sell } from './customers'
import { hash } from './folk'
import { post } from './ledger'
import { fill, type Moment, TALK, YOURS } from './lines'
import { log } from './log'
import { marketPrice, recordTrade } from './market'
import { between, pick, rand, randInt } from './rng'
import { floorPrice, MAX_PRICE } from './rules'
import { relicLimit } from './relics'
import { perk } from './stars'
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
  /** The buyer's class, in the 3D shop. */
  buyer?: ClassId
  /** What was said so far, by you and by them. */
  talk?: Said[]
}
export interface Said { you: boolean; text: string }
export interface HaggleResult { /** Their parting words. */ words?: string; id: string; tick: number; side: 'sell' | 'buy'; customer: string; item: string; price: number; best: number; clerkPrice: number; byPlayer: boolean }
export type HaggleCommand =
  | { type: 'haggleCounter'; id: string; price: number }
  | { type: 'haggleQuality'; id: string }
  | { type: 'haggleBundle'; id: string; item: string }
  | { type: 'haggleRefuse'; id: string }

interface Traits { limit: number; patience: [number, number]; quality: number; bundle: number; accept: number; clues: string[] }
const TRAITS: Record<Personality, Traits> = {
  hurried: { limit: 1.27, patience: [1, 2], quality: -0.04, bundle: 0.55, accept: 0.75, clues: ['Keeps glancing at the door', 'Their caravan leaves within the hour', 'Did not take their gloves off', 'Answers before you finish asking'] },
  proud: { limit: 1.14, patience: [2, 3], quality: 0.13, bundle: 0.5, accept: 0.4, clues: ['Wears their guild badge high', 'Mentions their famous patron twice', 'Looks at the ceiling, and sighs', 'Holds goods up to the light, for everyone to see'] },
  thrifty: { limit: 1.03, patience: [2, 3], quality: 0.01, bundle: 1.15, accept: 0.35, clues: ['Counts their coins before speaking', 'Asks what else is on sale', 'Has mended the same coat five times', 'Turns every price tag over'] },
  friendly: { limit: 1.13, patience: [3, 3], quality: 0.05, bundle: 1.05, accept: 0.6, clues: ['Asks how business is going', 'Remembers your name', 'Said hello to the thing in the cellar', 'Is in no hurry at all'] },
}

export const temperFrom = (clue: string) => PERSONALITIES.find(p => TRAITS[p].clues.includes(clue))!

const roundUpTo = (h: Haggle, x: number) => (h.side === 'sell' ? Math.min(h.maxPrice, Math.round(x)) : Math.max(h.maxPrice, Math.round(x)))

/** The price a clerk reaches, or 0 when no deal is possible. */
export function clerkResult(s: GameState, h: Haggle): number {
  const skill = s.clerks.reduce((a, k) => Math.max(a, k.skill), 0)
  const price = Math.round(h.offer + (h.maxPrice - h.offer) * (0.3 + 0.25 * skill))
  if (h.side === 'buy') return price
  const floor = floorPrice(s, h.item)
  return floor > h.maxPrice ? 0 : Math.max(floor, price)
}

export function startHaggle(s: GameState, item: string, side: 'sell' | 'buy' = 'sell', temper?: Personality): Haggle | null {
  if (side === 'sell' && !reserve(s, item, 1)) return null
  const rolled = pick(s, PERSONALITIES), personality = temper ?? rolled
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
  say(h, 'open')
  h.clerkPrice = clerkResult(s, h)
  s.haggles.push(h)
  return h
}

/** A customer who wants to buy speaks in their own way. The words follow from who and when, never from the dice. */
const words = (h: Haggle, m: Moment) => fill(TALK[m][h.personality], hash(`${h.id} ${m} ${h.patience}`), { x: h.offer, item: byId(h.item).name.toLowerCase(), extra: h.bundle && byId(h.bundle).name.toLowerCase() })
/** Sets what they answer now. `plain` is what someone selling to you says instead. */
export function say(h: Haggle, m: Moment, plain = `It's yours for ${h.offer}.`): void {
  h.reply = h.side === 'sell' ? words(h, m) : plain
  h.talk = [...(m === 'open' || m === 'fine' ? [] : h.talk ?? []), { you: false, text: h.reply }]
}
const youSay = (h: Haggle, m: keyof typeof YOURS, x?: number) => {
  h.talk = [...(h.talk ?? []), { you: true, text: fill(YOURS[m], hash(`${h.id} you ${m} ${h.patience}`), { x, extra: h.bundle && byId(h.bundle).name.toLowerCase() }) }]
}

function close(s: GameState, h: Haggle, price: number, byPlayer: boolean, refused = false): void {
  s.haggles = s.haggles.filter(x => x !== h)
  if (h.side === 'sell') release(s, h.item, 1)
  if (h.bundle) release(s, h.bundle, 1)
  const name = byId(h.item).name
  s.haggleResults.push({ id: h.id, tick: s.tick, side: h.side, customer: h.customer, item: h.item, price, best: h.maxPrice, clerkPrice: h.clerkPrice, byPlayer, words: words(h, price ? 'deal' : refused ? 'refused' : 'walk') })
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
    sell(s, h.bundle, 1, share, { kind: 'haggle', ref: h.id, buyer: h.buyer, note: `${byId(h.bundle).name} added to a deal with ${h.customer}` })
  }
  sell(s, h.item, 1, main, { kind: 'haggle', ref: h.id, buyer: h.buyer, note: `${who} sold ${name} to ${h.customer}` }, byPlayer && price === h.maxPrice)
  if (byPlayer && price === h.maxPrice) relicLimit(s)
  log(s, 'good', `${who} sold ${name}${h.bundle ? ` and ${byId(h.bundle).name}` : ''} to ${h.customer}`, price)
}

/** Uses up patience. When it runs out a buyer settles at their last offer; a seller leaves, so gold is never spent unasked. */
function spend(s: GameState, h: Haggle, m: Moment, plain: string): Result {
  h.patience--
  say(h, m, plain)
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
      close(s, h, 0, true, true)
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
      // The patient ear follows from who and when, never from the dice.
      const free = selling && (hash(`${h.id} ear ${h.talk?.length}`) >>> 8) % 100 < Math.round(perk(s.world, 'ear') * 100)
      youSay(h, 'counter', price)
      if (!free) h.patience--
      if (h.patience <= 0) {
        // The last word: a fair price is taken, an unfair one ends the talk.
        close(s, h, within && rand(s) < 0.75 ? price : 0, true)
        return OK
      }
      const far = Math.abs(price - h.maxPrice) / h.maxPrice > 0.2 && !within
      h.offer = roundUpTo(h, h.offer + (h.maxPrice - h.offer) * (far ? 0.1 : 0.4))
      say(h, h.patience === 1 ? 'last' : far ? 'far' : 'near', far ? `You must be joking. ${h.offer}.` : `Let's say ${h.offer}.`)
      return OK
    }
    case 'haggleQuality': {
      const shift = selling ? 1 + t.quality : 1 - t.quality * 0.7
      h.maxPrice = Math.max(1, Math.round(h.maxPrice * shift))
      h.offer = t.quality > 0.03 ? roundUpTo(h, h.offer + (h.maxPrice - h.offer) * 0.5) : roundUpTo(h, h.offer)
      youSay(h, 'quality')
      return spend(s, h, 'quality', t.quality > 0.1 ? `A fair point. ${h.offer}, then.` : t.quality > 0.03 ? `I suppose so. ${h.offer}.` : `I have eyes. Still ${h.offer}.`)
    }
    case 'haggleBundle': {
      if (!selling) return fail('You can only add items when selling.')
      if (h.bundle) return fail('You already added an item.')
      if (!isItem(c.item)) return fail('Unknown item.')
      if (h.buyer && !suits(h.buyer, c.item)) return fail(`They have no use for that. ${onlyFor(c.item)}.`)
      if (marketPrice(s, c.item) > marketPrice(s, h.item)) return fail('Add something cheaper than the main item.')
      if (available(s, c.item) < 1 || !reserve(s, c.item, 1)) return fail('You have none of those to spare.')
      h.bundle = c.item
      const extra = marketPrice(s, c.item) * t.bundle
      h.maxPrice += Math.round(extra)
      h.clerkPrice += marketPrice(s, c.item)
      h.offer = roundUpTo(h, h.offer + extra * 0.95 + (h.maxPrice - extra - h.offer) * clamp(t.bundle - 0.7, 0, 0.5))
      youSay(h, 'bundle')
      return spend(s, h, 'bundle', '')
    }
  }
}

export function tickHaggles(s: GameState): void {
  for (const h of s.haggles.filter(x => x.endsAt <= s.tick)) {
    if (h.side === 'sell') h.clerkPrice = clerkResult(s, h)
    close(s, h, h.side === 'sell' ? h.clerkPrice : 0, false)
  }
}
