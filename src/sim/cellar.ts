import { crewEffect } from './goblins'
import { byId, CATEGORIES, type Category, isItem, ITEMS } from './catalog'
import { HATCH_SIDE } from './layout'
import { post } from './ledger'
import { log } from './log'
import { marketPrice, wholesalePrice } from './market'
import { between, pick, rand } from './rng'
import { townFor } from './seasons'
import { clamp, DAY, dayOf, nextId } from './state'
import { addStock, takeStock } from './stock'
import { fail, type GameState, OK, type Result } from './types'
import { CURSES, relicFed, relicGives } from './relics'
import { perk } from './stars'
import { themedKind } from './stands'
import { broke, step } from './trials'
import { inStore, settle, tidy } from './world'
import { freeSpace } from './yard'

export const OUTCOMES = ['nothing', 'coins', 'item', 'rare', 'blessing', 'curse', 'jackpot'] as const
export type Outcome = (typeof OUTCOMES)[number]
type Odds = Record<Outcome, number>
export interface Feeding { tick: number; fed: string; outcome: Outcome; gold: number; item: string | null; qty: number; /** Market worth of what came back. */ value: number; effect: string | null; byHand: boolean }
export interface FeedRecord { fed: number; spent: number; back: number; seen: Partial<Record<Outcome, number>> }
export interface Cellar {
  /** Its own dice. Nothing else in the game rolls them, so waiting or reloading changes nothing. */
  rng: number
  craving: Category
  eaten: number
  /** Feedings in a row that brought nothing good. */
  sulk: number
  record: Partial<Record<Category, FeedRecord>>
  history: Feeding[]
  /** What the chute drops in every evening. */
  auto: string | null
}
export type CellarCommand = { type: 'feed' } | { type: 'setFeeding'; item: string | null }

/** Feedings a day, and how many of them the chute manages. */
export const APPETITE = 4
export const CHUTE = 2
export const appetite = (s: GameState) => APPETITE + perk(s.world, 'helping') + relicGives(s.world, 'mouth')
const OPENS = 3, SUPPER = 660

export interface Effect { name: string; text: string; good: boolean; visits?: number; pace?: number; pay?: number }
export const EFFECTS: Record<string, Effect> = {
  crowd: { name: 'Drawn in', text: '40% more customers', good: true, visits: 1.4 },
  swift: { name: 'Light feet', text: 'You and your helpers walk 30% faster', good: true, pace: 1.3 },
  charm: { name: 'Golden tongue', text: 'Customers pay 10% more', good: true, pay: 1.1 },
  dread: { name: 'Bad dreams', text: '25% fewer customers', good: false, visits: 0.75 },
  mire: { name: 'Heavy feet', text: 'You and your helpers walk 20% slower', good: false, pace: 0.8 },
  sour: { name: 'Sour looks', text: 'Customers pay 7% less', good: false, pay: 0.93 },
}

const odds = (coins: number, item: number, rare: number, blessing: number, curse: number, jackpot: number): Odds =>
  ({ nothing: 1 - coins - item - rare - blessing - curse - jackpot, coins, item, rare, blessing, curse, jackpot })
/** What it is fed shifts its mood. The player finds these out by feeding it. */
export const KINDS_ODDS: Record<Category, Odds> = {
  weapons: odds(0.26, 0.13, 0.095, 0.03, 0.09, 0.008),
  armor: odds(0.28, 0.21, 0.065, 0.05, 0.03, 0.006),
  potions: odds(0.24, 0.17, 0.045, 0.14, 0.06, 0.006),
  food: odds(0.42, 0.13, 0.05, 0.06, 0.02, 0.004),
  materials: odds(0.2, 0.34, 0.055, 0.03, 0.04, 0.005),
  curios: odds(0.17, 0.1, 0.075, 0.07, 0.07, 0.015),
}
const GOOD: Outcome[] = ['coins', 'item', 'rare', 'blessing', 'jackpot']

/** A craving, a kind hand and a long run of bad luck all move odds from nothing to something. */
export function oddsFor(c: { sulk: number; craving: Category }, kind: Category, byHand: boolean): Odds {
  const base = KINDS_ODDS[kind]
  const keep = (c.craving === kind ? 0.75 : 1) * (byHand ? 1 : 1.15) * (1 - 0.07 * Math.min(8, Math.max(0, c.sulk - 1)))
  const nothing = Math.min(0.9, base.nothing * keep), left = 1 - nothing - base.curse
  const good = GOOD.reduce((a, k) => a + base[k], 0)
  return { ...Object.fromEntries(GOOD.map(k => [k, (base[k] * left) / good])), nothing, curse: base.curse } as Odds
}

for (const [id, e] of Object.entries(EFFECTS)) if (!e.good) CURSES.add(id)

export const cellarOpen = (s: GameState) => dayOf(s.tick) >= OPENS
/** Known from the day alone, so it never touches the dice. */
const cravingOn = (seed: number, day: number): Category => pick({ rng: (seed * 7919 + day * 104729) | 0 }, CATEGORIES)
export const newCellar = (seed: number, day = 1): Cellar => ({ rng: (seed * 48271 + 11939) | 0, craving: cravingOn(seed, day), eaten: 0, sulk: 0, record: {}, history: [], auto: null })

/** What upgrades and choices change for good. */
const LASTING: [id: string, what: 'visits' | 'pace' | 'pay', by: number][] = [
  ['cases', 'pay', 1.06], ['charter', 'pay', 1.1], ['collector', 'pay', 1.12], ['collector', 'visits', 0.8], ['royal', 'pay', 1.15], ['realm', 'visits', 1.5],
]
/** Everything a blessing, a curse, the season or town news changes goes through here, and what makes customers pay more for good. */
export const effect = (s: GameState, what: 'visits' | 'pace' | 'pay') =>
  s.world!.effects.reduce((a, e) => a * (EFFECTS[e.id][what] ?? 1), LASTING.reduce((a, [id, k, x]) => a * (k === what && s.upgrades.includes(id) ? x : 1), 1)) * (what === 'pace' ? 1 : townFor(s, what) * crewEffect(s, what)) * (what === 'pay' && perk(s.world, 'theme') && themedKind(s.world!) ? 1 + perk(s.world, 'theme') : 1)

export function cellarDaily(s: GameState): void {
  const c = s.world!.cellar
  c.eaten = 0
  delete s.world!.trials.run.dining
  c.craving = cravingOn(s.seed, dayOf(s.tick))
  if (dayOf(s.tick) === OPENS) log(s, 'info', 'Something is scratching at the cellar hatch in the storeroom')
}

/** Goods worth about this much, and coins for whatever they fall short. */
function gift(s: GameState, dice: Cellar, worth: number, fed: string, rare: boolean): { item: string | null; qty: number; gold: number } {
  const pool = ITEMS.filter(i => i.id !== fed && i.id !== 'lucky_coin' && marketPrice(s, i.id) <= worth * 1.1 && (!rare || i.category !== 'food'))
  const close = pool.filter(i => marketPrice(s, i.id) >= worth * 0.55)
  const best = close.length ? close : pool.sort((a, b) => marketPrice(s, b.id) - marketPrice(s, a.id)).slice(0, 3)
  const i = best.length ? pick(dice, best) : null
  if (!i) return { item: null, qty: 0, gold: Math.max(1, Math.round(worth)) }
  const price = marketPrice(s, i.id), qty = clamp(Math.floor(worth / price), 1, 10)
  if (freeSpace(s) < qty) return { item: null, qty: 0, gold: Math.max(1, Math.round(worth * 0.7)) }
  return { item: i.id, qty, gold: Math.max(0, Math.round(worth - price * qty)) }
}

/** One piece goes down. It has already left the stock. */
function eat(s: GameState, fed: string, value: number, cogs: number, byHand: boolean): void {
  const w = s.world!, c = w.cellar, kind = byId(fed).category, o = oddsFor(c, kind, byHand)
  let r = rand(c)
  const outcome = OUTCOMES.find(k => (r -= o[k]) < 0) ?? 'nothing'
  const f: Feeding = { tick: s.tick, fed, outcome, gold: 0, item: null, qty: 0, value: 0, effect: null, byHand }
  if (outcome === 'coins') f.gold = Math.max(1, Math.round(value * between(c, 0.7, 2.1)))
  if (outcome === 'jackpot') f.gold = Math.max(10, Math.round(value * between(c, 14, 34)))
  if (outcome === 'item') Object.assign(f, gift(s, c, value * between(c, 0.8, 2), fed, false))
  if (outcome === 'rare') Object.assign(f, gift(s, c, value * between(c, 3, 6), fed, true))
  if (outcome === 'blessing' || outcome === 'curse') {
    f.effect = pick(c, Object.keys(EFFECTS).filter(k => EFFECTS[k].good === (outcome === 'blessing')))
    // Only one at a time: a new one takes the place of the old.
    w.effects = [{ id: f.effect, until: s.tick + DAY }]
  }
  post(s, f.gold, { kind: 'fed', item: fed, qty: 1, cogs, note: `Fed ${byId(fed).name} to the cellar` })
  if (f.item) {
    addStock(s, f.item, f.qty, 0)
    f.value = marketPrice(s, f.item) * f.qty
    const used = w.crates.filter(x => HATCH_SIDE.some(([a, b]) => x.x === a && x.z === b))
    const [x, z] = HATCH_SIDE.find(([a, b]) => !used.some(u => u.x === a && u.z === b)) ?? HATCH_SIDE[0]
    w.crates.push({ id: nextId(s, 'b'), item: f.item, qty: f.qty, x, z })
  }
  f.value += f.gold
  c.sulk = outcome === 'nothing' || outcome === 'curse' ? c.sulk + 1 : 0
  c.eaten++
  if (outcome === 'nothing' || outcome === 'curse') step(s, 'unlucky', 5)
  else broke(s, 'unlucky', 'The cellar gave something good')
  if (byHand && byId(fed).basePrice >= 200) step(s, 'dining', 4)
  relicFed(s, outcome !== 'nothing' && outcome !== 'curse')
  const row = (c.record[kind] ??= { fed: 0, spent: 0, back: 0, seen: {} })
  row.fed++
  row.spent += value
  row.back += f.value
  row.seen[outcome] = (row.seen[outcome] ?? 0) + 1
  c.history.push(f)
  if (c.history.length > 40) c.history.shift()
  log(s, outcome === 'curse' ? 'bad' : outcome === 'nothing' ? 'info' : 'good', `The cellar ate ${byId(fed).name}. ${tell(f)}`, f.gold || undefined)
}
export function tell(f: Feeding): string {
  const goods = f.item ? `${byId(f.item).name}${f.qty > 1 ? ` x${f.qty}` : ''}` : ''
  switch (f.outcome) {
    case 'nothing': return 'Nothing came back'
    case 'coins': return `It spat out ${f.gold} gold`
    case 'jackpot': return `It coughed up a hoard of ${f.gold} gold`
    case 'item': case 'rare': return goods ? `It pushed out ${goods}${f.gold ? ` and ${f.gold} gold` : ''}` : `It spat out ${f.gold} gold`
    default: return `${EFFECTS[f.effect!].name}: ${EFFECTS[f.effect!].text.toLowerCase()} for a day`
  }
}

export function tickCellar(s: GameState): void {
  const w = s.world!, c = w.cellar
  if (w.effects.length) w.effects = w.effects.filter(e => e.until > s.tick)
  if (s.tick % DAY !== SUPPER || !c.auto || !s.upgrades.includes('chute') || !cellarOpen(s)) return
  for (let n = 0; n < CHUTE && c.eaten < appetite(s) && inStore(s, c.auto) > 0; n++) {
    const value = wholesalePrice(s, c.auto), cogs = takeStock(s, c.auto, 1)
    settle(s, c.auto)
    eat(s, c.auto, value, cogs, false)
  }
}

export function applyCellar(s: GameState, c: CellarCommand): Result {
  const w = s.world!
  if (c.type === 'setFeeding') {
    if (!s.upgrades.includes('chute')) return fail('Build the feeding chute first.')
    if (c.item !== null && !isItem(c.item)) return fail('Unknown item.')
    w.cellar.auto = c.item
    return OK
  }
  if (!cellarOpen(s)) return fail('The hatch will not move.')
  if (!w.hands) return fail('Your hands are empty. Bring it something to eat.')
  if (w.cellar.eaten >= appetite(s)) return fail('It is full. It will be hungry again tomorrow.')
  const { item } = w.hands, value = wholesalePrice(s, item)
  w.hands.qty--
  tidy(w)
  const cogs = takeStock(s, item, 1)
  settle(s, item)
  eat(s, item, value, cogs, true)
  return OK
}
