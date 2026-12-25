import { applyChoice, type ChoiceCommand } from './choices'
import { applyCampaign, type CampaignCommand, checkBankruptcy, setGoals } from './campaign'
import { byId, CATEGORIES, type Category, isItem, ITEMS } from './catalog'
import { classOf, keenness, suits, TRADES, zeal } from './classes'
import { applyCellar, cellarDaily, type CellarCommand, effect, tickCellar } from './cellar'
import { addChampion, applyChampion, type ChampionCommand, refreshMissions, tickChampions } from './champion'
import { beginCraft, craftByHand, giveUp, mendByHand } from './craft'
import { applyLoan, type LoanCommand, payBills } from './costs'
import { sell, wantedCategory } from './customers'
import { applyStars, award, type StarCommand } from './feats'
import { newGame } from './engine'
import { bought, calm, feel, FOLK, FRIEND, greet, GRUDGE, hash, lookOf, regardOf, regularOf, talked, temperOf, warmth } from './folk'
import { applyHaggle, type HaggleCommand, say, startHaggle } from './haggle'
import { CALM, guardOf, porterOf, SAFE, saved, UNLOADS, SOOTHE, someone } from './goblins'
import { applyHelper, type HelperCommand, nightly, refreshGoblins, tickHelpers } from './helpers'
import { ASIDE, browseSpot, DOOR, INSIDE, onGround, OUTSIDE, type Point, QUEUE_PLACES } from './layout'
import { post, rollUp } from './ledger'
import { type Chat, CHATTER, fill, GOSSIP, TRADE_TALK, UNFIT } from './lines'
import { log } from './log'
import { DEAL, dealToday, marketPrice, orderPrice, recordTrade, tickMarket, wholesalePrice } from './market'
import { newsDaily, running } from './news'
import { seasonDaily, townFor } from './seasons'
import { applyNight, type NightCommand, tickNight } from './night'
import { applyOpportunity, type OpportunityCommand, tickDeals } from './opportunities'
import { applyRival, grudged, knock, loyal, type RivalCommand, rivalDaily, rivalOpen, theirPrice } from './rival'
import { between, pick, rand, randInt } from './rng'
import { applyRule, listPrice, type RuleCommand } from './rules'
import { applyRelics, misfortune, openCase, type RelicCommand, relicGives, relicsDaily } from './relics'
import { core, perk, showcased } from './stars'
import { clamp, DAY, dayOf, nextId } from './state'
import { broken, dayEnds, nightEnds, watch } from './attempts'
import { broke, step } from './trials'
import { release, reserve, spoilDaily } from './stock'
import { TUNE } from './tuning'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'
import { applyStand, fillShelf, newStand, shown, SLOTS, type StandCommand, STANDS, takes } from './stands'
import { CRATE_SIZE, type Customer, inStore, NEW_WORLD, type Pile, settle, tidy } from './world'
import { arrive, freeSpace } from './yard'

export type WorldCommand =
  | { type: 'order'; item: string; qty: number }
  | { type: 'takeCrate'; crate: string }
  | { type: 'putDown'; x: number; z: number }
  | { type: 'takeStore'; item: string }
  | { type: 'stow' }
  | { type: 'shelve'; shelf: number }
  | { type: 'unshelve'; shelf: number; slot: number }
  | { type: 'serve' }
  | { type: 'craft'; item: string; skill: number }
  | { type: 'beginCraft'; item: string }
  | { type: 'giveUp' }
  | { type: 'swapHands' }
  | { type: 'setCry'; category: Category | null }
  | { type: 'mend'; helper: string; skill: number }
  | { type: 'upgrade'; id: string }
  | { type: 'setAutoOrders'; on: boolean }
  | { type: 'setAutoSend'; chance: number }
export type ShopCommand = WorldCommand | StandCommand | HaggleCommand | LoanCommand | HelperCommand | CellarCommand | ChampionCommand | OpportunityCommand | RivalCommand | NightCommand
  | Extract<RuleCommand, { type: 'setMarkup' | 'setPrice' | 'setMinMargin' | 'setRestock' }>
  | ChoiceCommand
  | StarCommand
  | RelicCommand
  | Extract<CampaignCommand, { type: 'payDebt' }>

export const SOLO = {
  startGold: 220,
  capacity: 90,
  visits: 14,
  /** Ticks an order takes to reach the yard. */
  delivery: 100,
  /** Ticks a customer waits at the counter. */
  patience: 110,
  /** Ticks left when someone waiting speaks up. */
  warning: 45,
  /** Metres a customer walks per tick. */
  pace: 0.6,
  haggleShare: 0.3,
  /** Typical limit of a customer who does not haggle, as a share of market price. */
  willing: 1.15,
}

const FIRST_GOODS = ['bread', 'cheese', 'twine', 'herbs', 'salve', 'healing', 'dagger', 'cap']
const TOWN_GOODS = ['apples', 'trail_rations', 'honey', 'glass', 'oak', 'leather', 'iron', 'antidote', 'gloves', 'buckler', 'boots', 'short_bow', 'iron_sword']
export function sellsToYou(s: GameState, id: string): boolean {
  const n = s.world!.suppliers
  if (id === 'coal' && s.upgrades.includes('golems')) return true
  if (id === 'steel' && s.upgrades.includes('workshop')) return true
  if (FIRST_GOODS.includes(id) || (n >= 1 && TOWN_GOODS.includes(id))) return true
  const i = byId(id)
  return n >= 2 && i.basePrice <= 90 + s.contacts * 90 && (i.category !== 'curios' || s.contacts >= 1)
}

/** Room each storage upgrade adds. Four widened shelves full of goods hold 432, and all of that counts. */
const STORAGE = { rack: 90, vault: 320 }
/** Gives an older save the room its upgrades bring today. */
export function roomy(s: GameState): void {
  const owed = SOLO.capacity + (s.upgrades.includes('rack') ? STORAGE.rack : 0) + (s.upgrades.includes('vault') ? STORAGE.vault : 0)
  s.shop.capacity = Math.max(s.shop.capacity, owed)
}
export interface ShopUpgrade { id: string; name: string; text: string; cost: number; after?: string; /** Debt milestones to reach first. */ milestone?: number; effect(s: GameState): void }
const shelf = (id: string, name: string, cost: number, after?: string): ShopUpgrade =>
  ({ id, name, text: `${SLOTS} more places to show goods, +6 rent a night`, cost, after, effect: s => { s.world!.shelves.push(Array(SLOTS).fill(null)); s.world!.stands.push(newStand()) } })
const beds = (id: string, name: string, more: number, cost: number, after?: string): ShopUpgrade =>
  ({ id, name, text: `Beds for ${more} more ${more === 1 ? 'goblin' : 'goblins'}`, cost, after, effect: s => { s.world!.slots += more } })
/** These only switch something on, which the rules look up by name. */
const open = (id: string, name: string, text: string, cost: number, after?: string): ShopUpgrade => ({ id, name, text, cost, after, effect: () => {} })
export const HELP_UPGRADES: ShopUpgrade[] = [
  { ...beds('nook', 'Goblin nook', 1, 110), text: 'Hire your first helper, to carry and shelve goods' },
  open('orderbook', 'Order book', 'Goods are reordered by your rules', 160, 'nook'),
  open('training', 'Counter training', 'Helpers can serve customers', 190, 'nook'),
  open('workshop', 'Open the workshop', 'Make weapons, armor, potions, food and curios by hand, at the forge and the potion bench. Steel can be ordered', 320, 'supplier1'),
  beds('beds', 'More straw beds', 1, 190, 'nook'),
  open('tools', 'Helper tools', 'Goblins can craft, and mend golems for a strong day', 420, 'workshop'),
  open('golems', 'Golem plans', 'Build a golem: a porter, a smith or a guardian. It stands on a plinth and needs no bed. Coal can be ordered', 480, 'workshop'),
  open('plinth2', 'Second plinth', 'Room for one more golem', 900, 'golems'),
  open('shoes', 'Goblin shoes', 'Goblins walk 20% faster, and run while anyone waits at the counter', 200, 'beds'),
  open('plating', 'Golem plating', 'Golems walk and work 20% faster, worn or not, and wear down 40% slower', 360, 'golems'),
  beds('loft', 'Sleeping loft', 2, 600, 'beds'),
  open('scout', 'Goblin scout', "Reads the Crooked Coin's prices every morning, and can keep yours just below them", 360, 'nook'),
  open('overseer', "Overseer's bell", 'Helpers can pick their own jobs, in your order of importance', 750, 'training'),
]
export const SHOP_UPGRADES: ShopUpgrade[] = [
  { id: 'basket', name: 'Carrying basket', text: 'Carry 20 units instead of 10', cost: 70, effect: s => { s.world!.carry = 20 } },
  shelf('shelf2', 'Second shelf', 130),
  { id: 'supplier1', name: 'Town suppliers', text: `${TOWN_GOODS.length} more goods to order`, cost: 180, effect: s => { s.world!.suppliers = 1 } },
  { id: 'boots', name: 'Good boots', text: 'Walk a quarter faster, and carry a second crate from the yard', cost: 150, effect: s => { s.world!.boots = 1 } },
  { id: 'sign1', name: 'Painted sign', text: '25% more customers', cost: 240, effect: s => { s.world!.fame += 0.25 } },
  { id: 'rack', name: 'Taller storeroom rack', text: `Storage +${STORAGE.rack}, +5 rent a night`, cost: 260, effect: s => { s.shop.capacity += STORAGE.rack } },
  shelf('shelf3', 'Third shelf', 420, 'shelf2'),
  { id: 'supplier2', name: 'Caravan suppliers', text: 'Order costlier goods. Trade contacts open even more', cost: 700, after: 'supplier1', effect: s => { s.world!.suppliers = 2 } },
  { id: 'sign2', name: 'Lantern sign', text: '35% more customers', cost: 800, after: 'sign1', effect: s => { s.world!.fame += 0.35 } },
  shelf('shelf4', 'Fourth shelf', 900, 'shelf3'),
  { id: 'crier', name: 'Town crier', text: '60% more customers. Choose what he shouts about, and 80% more of them want it', cost: 1300, after: 'sign2', effect: s => { s.world!.fame += 0.6 } },
]

const champion = (id: string, name: string, cost: number, after?: string): ShopUpgrade =>
  ({ id, name, text: 'One more champion to equip and send on missions', cost, after, effect: s => { addChampion(s); refreshMissions(s) } })
export const LUCK_UPGRADES: ShopUpgrade[] = [
  open('board', 'Notice board', 'Special orders, auctions, cheap shipments and odd finds, a few each day', 160),
  { ...champion('champion', 'A champion', 260), text: 'Someone to equip from your stock and send on missions for loot' },
  open('chute', 'Feeding chute', 'Feeds the cellar twice each evening. It likes your own hand a little better', 240, 'nook'),
  open('runner', 'Order runner', 'Special orders are filled from stock for a tenth of the pay', 340, 'board'),
  open('standing', 'Standing orders', 'Ready champions leave by themselves on missions that are safe enough', 420, 'champion'),
  champion('champion2', 'A second champion', 750, 'champion'),
  champion('champion3', 'A third champion', 4000, 'champion2'),
]
const late = (milestone: number, u: ShopUpgrade): ShopUpgrade => ({ ...u, milestone })
/** Each debt milestone opens the next steps up. */
export const LATE_UPGRADES: ShopUpgrade[] = [
  late(1, { id: 'lamps', name: 'Street lamps', text: '60% more customers, and strangers bring 20% more gold to the night market', cost: 1100, effect: s => { s.world!.fame += 0.6 } }),
  late(1, { id: 'vault', name: 'Stone storeroom', text: `Storage +${STORAGE.vault}, +10 rent a night`, cost: 900, after: 'rack', effect: s => { s.shop.capacity += STORAGE.vault } }),
  late(2, open('cases', 'Display cases', 'Customers pay 6% more', 4500)),
  late(2, beds('bunks', 'Bunkhouse', 2, 3200, 'loft')),
  late(2, open('abacus', 'Counting frames', 'Helpers serve twice as fast, and one customer in four takes something more', 3000, 'training')),
  late(3, { id: 'coach', name: 'Coach stop', text: '100% more customers', cost: 14_000, effect: s => { s.world!.fame += 1 } }),
  late(3, open('plinth3', 'Third plinth', 'Room for one more golem', 5500, 'plinth2')),
  late(3, beds('hall', "Goblins' hall", 3, 10_000, 'bunks')),
  late(4, open('charter', 'Guild charter', 'Customers pay 10% more', 30_000)),
]
export const owned = (s: GameState) => s.upgrades.filter(id => ALL_UPGRADES.some(u => u.id === id)).length
export const ALL_UPGRADES = [...HELP_UPGRADES, ...SHOP_UPGRADES, ...LUCK_UPGRADES, ...LATE_UPGRADES]
/** The debt before 2.2.0. A save from before the 3D shop had its own keeps to it, so nobody is asked for more. */
export const FIRST_GOALS = [500, 1600, 6000, 14000, 28000]
export const SHOP_GOALS = [600, 1800, 7000, 22_000, 55_000]

export function newShop(seed: number): GameState {
  const s = newGame(seed)
  Object.assign(s, { version: 2, gold: SOLO.startGold, startGold: SOLO.startGold, clerks: [], candidates: [], champions: [], missions: [], opportunities: [], haggles: [], log: [], stock: {} })
  s.rules.restock = {}
  s.shop.capacity = SOLO.capacity
  s.world = { shelves: [Array(SLOTS).fill(null)], crates: [], deliveries: [], hands: null, carry: CRATE_SIZE, fame: 0, suppliers: 0, boots: 0, customers: [], ...NEW_WORLD(seed), stands: [newStand()] }
  setGoals(s, SHOP_GOALS)
  refreshGoblins(s)
  for (const [item, qty] of [['bread', 10], ['cheese', 5], ['salve', 6], ['dagger', 3], ['cap', 3]] as const) arrive(s, item, qty, wholesalePrice(s, item))
  s.log = []
  log(s, 'info', 'Your first crates are in the yard')
  return s
}

export const visitsPerDay = (s: GameState) => SOLO.visits * (0.6 + s.reputation / 125) * (1 + s.world!.fame) * effect(s, 'visits') * loyal(s)

// Customers

const length = (p: Point[]) => p.slice(1).reduce((a, [x, z], i) => a + Math.hypot(x - p[i][0], z - p[i][1]), 0)
/** Where a walking customer is at a given moment, which may lie between two ticks. */
export function whereIs(c: Pick<Customer, 'path' | 't0' | 't1'>, at: number): { x: number; z: number; dx: number; dz: number; walking: boolean } {
  let left = length(c.path) * clamp(c.t1 > c.t0 ? (at - c.t0) / (c.t1 - c.t0) : 1, 0, 1)
  const walking = at < c.t1
  for (let i = 1; i < c.path.length; i++) {
    const [ax, az] = c.path[i - 1], [bx, bz] = c.path[i]
    const d = Math.hypot(bx - ax, bz - az)
    if (left <= d && d > 0) return { x: ax + ((bx - ax) * left) / d, z: az + ((bz - az) * left) / d, dx: (bx - ax) / d, dz: (bz - az) / d, walking }
    left -= d
  }
  const [x, z] = c.path.at(-1)!
  return { x, z, dx: 0, dz: 0, walking: false }
}
function walk(s: GameState, c: Customer, ...to: Point[]): void {
  const at = whereIs(c, s.tick)
  c.path = [[at.x, at.z], ...to]
  c.t0 = s.tick
  c.t1 = s.tick + Math.max(1, Math.ceil(length(c.path) / SOLO.pace))
}

/** Whether a shelf shows what they came for, and could use. */
const has = (s: GameState, shelf: number, c: Customer) =>
  s.world!.shelves[shelf].some(p => p && byId(p.item).category === c.want && suits(classOf(s, c.name), p.item))
function goBrowse(s: GameState, c: Customer, via: Point[]): boolean {
  const all = s.world!.shelves.map((_, i) => i).filter(i => !c.tried.includes(i))
  if (!all.length) return false
  const good = all.filter(i => has(s, i, c))
  // Without what they want in sight they look at one shelf, not all of them.
  if (!good.length && c.tried.length) return false
  c.shelf = pick(s, good.length ? good : all)
  c.tried.push(c.shelf)
  c.state = 'arriving'
  walk(s, c, ...via, browseSpot(c.shelf, between(s, -0.8, 0.8)))
  return true
}

/** Says something out loud. `share` is how often they bother, from 0 to 1. */
function speak(s: GameState, c: Customer, what: Chat | string[], share = 1, words: Parameters<typeof fill>[2] = {}): void {
  const key = hash(`${c.id} ${typeof what === 'string' ? what : 'gossip'} ${s.tick}`)
  if ((key >>> 8) % 100 >= share * 100) return
  c.said = fill(typeof what === 'string' ? CHATTER[what] : what, key, { want: c.want, ...words })
  c.saidAt = s.tick
}
/** What they say on coming in: about the news, or about you. */
function hello(s: GameState, c: Customer): void {
  const { back } = s.world!.rival
  if (back.includes(c.name)) { s.world!.rival.back = back.filter(n => n !== c.name); return speak(s, c, 'returned') }
  const news = running(s), regard = regardOf(s, c.name), h = hash(`${c.id} hello`)
  if (news.length && h % 10 < 4) speak(s, c, GOSSIP[news[(h >>> 5) % news.length].id])
  else if (h % 10 < 6) speak(s, c, TRADE_TALK[classOf(s, c.name)], 0.7)
  else if (regard <= GRUDGE) speak(s, c, 'grudge', 0.8)
  else if (regard >= FRIEND) speak(s, c, 'friend', 0.4)
  else speak(s, c, regularOf(s, c.name)?.visits === 1 ? 'first' : 'back', 0.3)
}
const named = (id: string) => byId(id).name.toLowerCase()

function visit(s: GameState): void {
  const inside = new Set(s.world!.customers.map(c => c.name)), away = new Set(s.world!.rival.won), free = FOLK.filter(n => !inside.has(n) && !away.has(n)), name = pick(s, free.length ? free : FOLK)
  const c: Customer = {
    id: nextId(s, 'c'), name, look: lookOf(s, name), want: wantedCategory(s, TRADES[classOf(s, name)].wants), state: 'arriving',
    path: [OUTSIDE], t0: s.tick, t1: s.tick, until: 0, shelf: 0, tried: [], place: -1, item: null, qty: 0, unit: 0, fine: [], haggles: false, haggle: null, mood: 'none',
  }
  s.world!.customers.push(c)
  s.stats.visitors++
  greet(s, name)
  goBrowse(s, c, [DOOR, INSIDE])
}

function leave(s: GameState, c: Customer, mood: Customer['mood']): void {
  const queued = c.place
  // A guardian earned the whole sale if they would have given up, and else its share of the custom it draws.
  if (mood === 'happy' && c.item && guardOf(s)) saved(s, c.qty * (c.unit - wholesalePrice(s, c.item)) * (c.gone && s.tick >= c.gone ? 1 : 1 - 1 / SAFE))
  c.state = 'leaving'
  c.mood = mood
  c.place = -1
  walk(s, c, ...(queued >= 0 && queued < 4 ? [[ASIDE[0], QUEUE_PLACES[queued][1]] as Point] : []), INSIDE, DOOR, OUTSIDE)
  if (queued < 0) return
  for (const x of s.world!.customers) if (x.place > queued) {
    x.place--
    x.state = 'toQueue'
    walk(s, x, QUEUE_PLACES[x.place])
    // Closing up in the queue takes no longer than it did.
    x.t1 = Math.min(x.t1, s.tick + Math.max(1, Math.ceil(length(x.path) / 1.25)))
  }
}

/** The customer decides against buying: what they held keeps its quality. */
function returnGoods(s: GameState, c: Customer): void {
  if (c.fine.length) (s.world!.fine[c.item!] ??= []).push(...c.fine)
  c.fine = []
  putBack(s, c.item!, c.qty)
}
/** Goods a customer decides against go back on a shelf, or to the storeroom when there is no room. */
function putBack(s: GameState, item: string, qty: number): void {
  let left = Math.min(qty, inStore(s, item))
  s.world!.shelves.forEach((_, i) => { left = fillShelf(s.world!, i, item, left) })
}

/** The most a customer will pay, as a share of market price. In the first ten days they are curious and forgive more. */
export function willing(s: GameState): number {
  const u = clamp(rand(s), 0.001, 0.999)
  return typical(s) + SPREAD * Math.log(u / (1 - u))
}
const SPREAD = 0.07
const typical = (s: GameState) => SOLO.willing + core(s.world, 'trade') + 0.1 * Math.max(0, 1 - (dayOf(s.tick) - 1) / 10)
/** The share of customers who would pay this without haggling. Counts the furniture it stands on, and their prices as you last read them. */
export function takers(s: GameState, id: string, price: number): number {
  const w = s.world!, on = w.shelves.flatMap((x, i) => (x.some(p => p?.item === id) ? [shown(w, i)] : []))
  const nice = on.length ? on.reduce((a, b) => a + b, 0) / on.length : 1
  const asked = price / marketPrice(s, id) / zeal(id) / nice + grudged(s, id, price, rivalOpen(s) ? w.rival.seen?.tags[id] : undefined)
  return 1 / (1 + Math.exp((asked - typical(s)) / SPREAD))
}

function choose(s: GameState, c: Customer): void {
  const w = s.world!
  const who = classOf(s, c.name), here = w.shelves[c.shelf].filter((p): p is Pile => !!p && suits(who, p.item))
  let options = here.filter(p => byId(p.item).category === c.want)
  if (!options.length) {
    if (goBrowse(s, c, [])) return
    if (rand(s) < 0.4) options = here
  }
  if (!options.length) {
    s.stats.noStock++
    // They look at one shelf when nothing suits them, but the goods for others may stand on any.
    const unfit = w.shelves.some(x => x.some(p => p && byId(p.item).category === c.want))
    speak(s, c, unfit ? UNFIT : 'none', 0.8)
    log(s, 'info', `${c.name} wanted ${c.want} and found none${unfit ? ` for a ${TRADES[who].name.toLowerCase()}` : ''}`)
    return leave(s, c, 'none')
  }
  const weights = options.map(p => byId(p.item).basePrice ** -TUNE.thrift * keenness(who, p.item))
  let r = rand(s) * weights.reduce((a, b) => a + b, 0)
  let p = options[Math.max(0, weights.findIndex(x => (r -= x) < 0))]
  const take = (x: Pile) => { p = x; unit = listPrice(s, x.item); base = byId(x.item).basePrice }
  let unit = 0, base = 0
  const nice = shown(w, c.shelf)
  take(p)
  c.haggles = base >= 20 && rand(s) < SOLO.haggleShare + relicGives(w, 'horn')
  if (!c.haggles) {
    // Nobody likes to pay more than next door.
    const limit = willing(s) - knock(s, p.item, unit)
    if (unit > marketPrice(s, p.item) * limit * zeal(p.item) * nice) {
      // Some look for something cheaper of the same kind before they give up. A smaller sum hurts less, so they forgive a little more.
      const other = options.filter(x => x !== p && listPrice(s, x.item) < unit && listPrice(s, x.item) <= marketPrice(s, x.item) * (limit + 0.05) * nice).sort((a, b) => listPrice(s, b.item) - listPrice(s, a.item))[0]
      if (!other || rand(s) < 0.6) {
        s.stats.tooDear++
        feel(s, c.name, -0.4)
        const there = theirPrice(s, p.item)
        if (there !== undefined && there < unit) speak(s, c, 'cheaper', 0.8, { x: there, item: named(p.item) })
        else speak(s, c, 'dear', 0.8, { x: unit, item: named(p.item) })
        log(s, 'info', `${c.name} found ${byId(p.item).name} too expensive at ${unit}`)
        return leave(s, c, 'none')
      }
      take(other)
      speak(s, c, 'swap', 1, { item: named(other.item) })
    }
  }
  const place = w.customers.filter(x => x.place >= 0).length
  if (place >= QUEUE_PLACES.length) { s.stats.leftQueue++; misfortune(s); speak(s, c, 'crowded'); return leave(s, c, 'cross') }
  c.item = p.item
  c.unit = unit
  c.qty = c.haggles ? 1 : Math.min(p.qty, base < 32 ? randInt(s, 1, 4) : 1)
  p.qty -= c.qty
  tidy(w)
  c.fine = w.fine[c.item]?.splice(0, c.qty) ?? []
  c.unit = Math.round(unit * effect(s, 'pay') * showcased(w, c.item) * (1 + c.fine.reduce((a, b) => a + b, 0) / c.qty))
  reserve(s, c.item, c.qty)
  c.state = 'toQueue'
  c.place = place
  const waits = SOLO.patience + randInt(s, 0, 40) + calm(s, c.name) + (someone(s, 'soother') ? SOOTHE : 0), guarded = guardOf(s)
  c.until = s.tick + Math.round(waits * (guarded ? CALM : 1))
  if (guarded) c.gone = s.tick + waits
  walk(s, c, ...(place < 3 ? [[ASIDE[0], QUEUE_PLACES[place][1]] as Point] : []), QUEUE_PLACES[place])
}

function tickVisitors(s: GameState): void {
  const w = s.world!
  if (rand(s) < visitsPerDay(s) / DAY) visit(s)
  for (const c of [...w.customers]) {
    if (c.place >= 0 && s.tick >= c.until) {
      const h = s.haggles.find(x => x.id === c.haggle)
      s.stats.leftQueue++
      s.reputation = clamp(s.reputation - 1.5, 0, 100)
      misfortune(s)
      log(s, 'bad', `${c.name} got tired of waiting`)
      feel(s, c.name, -2.5)
      if (h) { applyHaggle(s, { type: 'haggleRefuse', id: h.id }); if (h.bundle) putBack(s, h.bundle, 1) }
      else release(s, c.item!, c.qty)
      returnGoods(s, c)
      leave(s, c, 'cross')
      speak(s, c, 'tired')
      continue
    }
    // A word of warning, once, while there is still time to serve them.
    if (c.state === 'queue' && !c.haggle && c.until - s.tick === SOLO.warning) speak(s, c, 'waiting')
    if (s.tick < c.t1) continue
    if (c.state === 'arriving') { if (c.tried.length === 1) hello(s, c); c.state = 'browsing'; c.until = s.tick + randInt(s, 4, 10) }
    else if (c.state === 'browsing' && s.tick >= c.until) choose(s, c)
    else if (c.state === 'toQueue') c.state = 'queue'
    else if (c.state === 'leaving') w.customers = w.customers.filter(x => x !== c)
  }
}

/** Sends the customer off once their haggle has ended, with or without a deal. */
function afterHaggle(s: GameState, id: string): void {
  if (s.haggles.some(h => h.id === id)) return
  const c = s.world!.customers.find(x => x.haggle === id)
  const r = s.haggleResults.findLast(x => x.id === id)
  if (!c || c.place < 0 || !r) return
  if (r.price) { s.stats.sales++; s.reputation = clamp(s.reputation + 0.4, 0, 100) }
  else returnGoods(s, c)
  leave(s, c, r.price ? 'happy' : 'none')
  // Pushed to the edge of what they would pay, they still buy, but they notice.
  if (r.price) { bought(s, c.name); feel(s, c.name, r.price < r.best * 0.95 ? 0.8 : -0.4) } else feel(s, c.name, -0.6)
  if (r.words) { c.said = r.words; c.saidAt = s.tick }
}

/** Ends a customer's visit after a helper has dealt with them. */
export function letGo(s: GameState, c: Customer, sold: boolean): void {
  if (sold) s.stats.sales++
  else returnGoods(s, c)
  leave(s, c, sold ? 'happy' : 'none')
  if (sold) { bought(s, c.name); speak(s, c, 'helped', 0.25) }
}

/** What the thing being haggled over is worth, counting how well it was made. */
export const worthWith = (s: GameState, item: string, bonus: number) => Math.round(marketPrice(s, item) * (1 + bonus))
/** A sensible next counter: halfway to its worth, with anything added, but always a little above what they already offer. */
export const suggested = (s: GameState, h: { item: string; offer: number; bundle?: string }, bonus: number) => {
  const worth = worthWith(s, h.item, bonus) + (h.bundle ? marketPrice(s, h.bundle) : 0)
  return Math.max(h.offer + Math.max(1, Math.round(h.offer * 0.05)), Math.round((h.offer + worth) / 2))
}

export const atCounter = (s: GameState) => s.world!.customers.find(c => c.place === 0 && c.state === 'queue')

function serve(s: GameState): Result {
  const c = atCounter(s)
  if (!c) return fail('Nobody is waiting at the counter.')
  if (c.haggle) return fail(`You are already talking to ${c.name}.`)
  release(s, c.item!, c.qty)
  if (c.haggles) {
    const h = startHaggle(s, c.item!, 'sell', temperOf(s, c.name))!
    h.customer = c.name
    h.buyer = classOf(s, c.name)
    h.clerkPrice = c.unit
    // Blessings, upgrades, news, friendship, goods made for them, good furniture and good work all move what they offer and what they would pay.
    const pay = effect(s, 'pay') * showcased(s.world, c.item!) * warmth(s, c.name) * zeal(c.item!) * shown(s.world!, c.shelf) * (1 + (c.fine[0] ?? 0))
    h.maxPrice = Math.max(1, Math.round(h.maxPrice * pay * (1 + core(s.world, 'trade'))))
    h.offer = Math.max(1, Math.min(h.maxPrice, Math.round(h.offer * pay)))
    say(h, c.fine.length ? 'fine' : 'open')
    talked(s, c.name)
    // They give you time to talk, and this module ends it, not the haggle's own clock.
    c.until = Math.max(c.until, s.tick + 75)
    h.endsAt = Number.MAX_SAFE_INTEGER
    c.haggle = h.id
    return OK
  }
  const total = c.unit * c.qty, name = byId(c.item!).name
  step(s, 'oneman', 30)
  sell(s, c.item!, c.qty, total, { kind: 'sale', buyer: classOf(s, c.name), note: `You sold ${name}` })
  s.stats.sales++
  s.reputation = clamp(s.reputation + 0.4, 0, 100)
  log(s, 'sale', `${c.name} bought ${name}${c.qty > 1 ? ` x${c.qty}` : ''}`, total)
  leave(s, c, 'happy')
  bought(s, c.name)
  speak(s, c, 'thanks', 0.45)
  return OK
}

// The day

function newDay(s: GameState): void {
  dayEnds(s)
  relicsDaily(s)
  s.lastStats = s.stats
  s.stats = { visitors: 0, sales: 0, noStock: 0, tooDear: 0, leftQueue: 0 }
  spoilDaily(s)
  for (const i of ITEMS) settle(s, i.id)
  nightly(s)
  cellarDaily(s)
  payBills(s)
  if (dayOf(s.tick) % 2 === 0) refreshGoblins(s)
  newsDaily(s, k => ITEMS.some(i => i.category === k && (sellsToYou(s, i.id) || (s.stock[i.id]?.qty ?? 0) > 0)))
  seasonDaily(s)
  rivalDaily(s)
  const cheap = dealToday(s)
  if (cheap) log(s, 'good', `Your caravan partner sells ${cheap} ${Math.round(DEAL * 100)}% cheaper today`)
  nightEnds(s)
  checkBankruptcy(s)
  rollUp(s)
}

export function tickShop(s: GameState): void {
  if (s.campaign.mode === 'bankrupt') return
  const w = s.world!
  s.tick++
  tickMarket(s)
  if (s.tick % DAY === 0) newDay(s)
  for (const d of w.deliveries.filter(x => x.at <= s.tick)) arrive(s, d.item, d.qty, d.unit)
  w.deliveries = w.deliveries.filter(x => x.at > s.tick)
  tickCellar(s)
  tickVisitors(s)
  tickHelpers(s)
  tickNight(s)
  if (s.champions.length) tickChampions(s)
  tickDeals(s)
  watch(s)
  openCase(s)
  // Every quarter of an hour on the shop clock is often enough.
  if (s.tick % 15 === 0) award(s)
}

// What the player does

/** Ticks between two orders of the same goods. */
const APART = 2
/** Ticks an order placed now takes to reach the yard. */
export const deliveryTime = (s: GameState) => Math.round(SOLO.delivery * townFor(s, 'delivery') * (1 - perk(s.world, 'carts')))

/** With good boots a second crate goes under the first, if it is free or holds the same. */
const canSwitch = (s: GameState, item: string) => { const { boots, second } = s.world!; return !!boots && (!second || second.item === item) }
/** Room left in the player's hands for this item. */
export const room = (s: GameState, item: string) => {
  const { hands, carry } = s.world!
  if (!hands) return carry
  return hands.item === item ? carry - hands.qty : canSwitch(s, item) ? carry - (s.world!.second?.qty ?? 0) : 0
}
function grab(s: GameState, from: Pile): Result {
  const n = Math.min(room(s, from.item), from.qty)
  if (n <= 0) return fail('Your hands are full.')
  const w = s.world!
  // The other crate goes underneath, or comes back on top.
  if (w.hands && w.hands.item !== from.item) [w.hands, w.second] = [w.second, w.hands]
  w.hands = { item: from.item, qty: (w.hands?.qty ?? 0) + n }
  from.qty -= n
  tidy(w)
  return OK
}

export const applyWorldOrder = (s: GameState, item: string, qty: number) => applyWorld(s, { type: 'order', item, qty })
function applyWorld(s: GameState, c: WorldCommand): Result {
  const w = s.world!
  switch (c.type) {
    case 'order': {
      if (!isItem(c.item)) return fail('Unknown item.')
      const qty = wholeNumber(c.qty, 1, 999)
      if (qty === null) return fail('Quantity must be a whole number from 1 to 999.')
      if (!sellsToYou(s, c.item)) return fail('No supplier sells this to you yet.')
      const free = freeSpace(s)
      if (qty > free) return fail(`Only ${free} spaces left in the shop.`)
      const total = orderPrice(s, c.item, qty), unit = total / qty, name = byId(c.item).name
      if (total > s.gold) return fail('Not enough gold.')
      post(s, -total, { kind: 'restock', item: c.item, qty, note: `Ordered ${name}` })
      const porter = porterOf(s)
      if (porter) porter.worth += total * UNLOADS / (1 - UNLOADS)
      recordTrade(s, c.item, -qty)
      // The same goods ordered at one moment still arrive one order after the other.
      let at = s.tick + deliveryTime(s)
      while (w.deliveries.some(d => d.item === c.item && Math.abs(d.at - at) < APART)) at += APART
      w.deliveries.push({ item: c.item, qty, unit, at })
      log(s, 'info', `Ordered ${name} x${qty}`, -total)
      return OK
    }
    case 'takeCrate': {
      const crate = w.crates.find(x => x.id === c.crate)
      return crate ? grab(s, crate) : fail('That crate is gone.')
    }
    case 'takeStore': {
      if (!isItem(c.item) || inStore(s, c.item) < 1) return fail('There is none of that in the storeroom.')
      // The storeroom is whatever is not placed elsewhere, so picking up is enough.
      return grab(s, { item: c.item, qty: inStore(s, c.item) })
    }
    case 'unshelve': {
      const pile = w.shelves[c.shelf]?.[c.slot]
      return pile ? grab(s, pile) : fail('That place on the shelf is empty.')
    }
    case 'stow':
      if (!w.hands) return fail('Your hands are empty.')
      w.hands = null
      tidy(w)
      return OK
    case 'swapHands':
      if (!w.hands || !w.second) return fail('You carry only one crate.')
      ;[w.hands, w.second] = [w.second, w.hands]
      return OK
    case 'setCry':
      if (!s.upgrades.includes('crier')) return fail('Hire a town crier first.')
      if (c.category !== null && !CATEGORIES.includes(c.category)) return fail('Unknown kind of goods.')
      w.cry = c.category
      return OK
    case 'putDown': {
      if (!w.hands) return fail('Your hands are empty.')
      if (!onGround([c.x, c.z])) return fail('There is no room to put that here.')
      w.crates.push({ id: nextId(s, 'b'), ...w.hands, x: c.x, z: c.z })
      w.hands = null
      tidy(w)
      return OK
    }
    case 'shelve': {
      if (!w.shelves[c.shelf]) return fail('There is no shelf there.')
      if (!w.hands) return fail('Your hands are empty.')
      const st = w.stands[c.shelf]
      if (!takes(st, w.hands.item)) return fail(`${STANDS[st.kind].name}: ${STANDS[st.kind].text.toLowerCase()}.`)
      const left = fillShelf(w, c.shelf, w.hands.item, w.hands.qty)
      if (left === w.hands.qty) return fail(w.shelves[c.shelf].every(Boolean) ? 'This shelf is full.' : 'The free places here are planned for other goods.')
      w.hands.qty = left
      tidy(w)
      return OK
    }
    case 'serve': return serve(s)
    case 'craft': return craftByHand(s, c.item, c.skill)
    case 'beginCraft': return beginCraft(s, c.item)
    case 'giveUp': return giveUp(s)
    case 'mend': return mendByHand(s, c.helper, c.skill)
    case 'setAutoOrders':
      if (!s.upgrades.includes('runner')) return fail('Hire an order runner first.')
      w.autoOrders = !!c.on
      return OK
    case 'setAutoSend':
      if (!s.upgrades.includes('standing')) return fail('You have no standing orders yet.')
      if (typeof c.chance !== 'number' || !(c.chance >= 0 && c.chance <= 0.95)) return fail('Choose a chance from 0 to 95%.')
      w.autoSend = c.chance
      return OK
    case 'upgrade': {
      const u = ALL_UPGRADES.find(x => x.id === c.id)
      if (!u) return fail('Unknown upgrade.')
      if (s.upgrades.includes(u.id)) return fail('You already have this.')
      if (u.after && !s.upgrades.includes(u.after)) return fail(`Needs ${ALL_UPGRADES.find(x => x.id === u.after)!.name} first.`)
      if (s.campaign.milestone < (u.milestone ?? 0)) return fail(`Opens at debt milestone ${u.milestone}.`)
      if (u.cost > s.gold) return fail('Not enough gold.')
      post(s, -u.cost, { kind: 'upgrade', ref: u.id, note: u.name })
      s.upgrades.push(u.id)
      u.effect(s)
      log(s, 'good', `Upgrade: ${u.name}`, -u.cost)
      return OK
    }
  }
}

export function applyShop(s: GameState, c: ShopCommand): Result {
  const r = obey(s, c)
  if (r.ok) broken(s)
  return r
}
/** What a haggle you ended means for the tricky achievements. */
function judge(s: GameState, refused: boolean): void {
  const { price, best, customer } = s.haggleResults.at(-1)!
  if (refused) return step(s, 'nothanks', 5)
  if (!price) return
  broke(s, 'nothanks', `You made a deal with ${customer}`)
  step(s, 'oneman', 30)
  if (price === best) step(s, 'mind', 3)
  else broke(s, 'mind', `${customer} would have paid ${best}, not ${price}`)
}
function obey(s: GameState, c: ShopCommand): Result {
  if (s.campaign.mode === 'bankrupt') return fail('The shop is bankrupt. Start a new game or load a save.')
  switch (c.type) {
    case 'haggleCounter': case 'haggleQuality': case 'haggleBundle': case 'haggleRefuse': {
      const h = s.haggles.find(x => x.id === c.id)
      const bundled = h?.bundle
      const r = applyHaggle(s, c)
      if (h?.bundle && !bundled) settle(s, h.bundle)
      const last = s.haggleResults.at(-1)
      if (h?.bundle && last?.id === h.id && !last.price) putBack(s, h.bundle, 1)
      if (h && last?.id === h.id && !s.haggles.includes(h)) judge(s, c.type === 'haggleRefuse')
      afterHaggle(s, c.id)
      return r
    }
    case 'takeLoan': case 'repayLoan': return applyLoan(s, c)
    case 'setMarkup': case 'setPrice': case 'setMinMargin': case 'setRestock': return applyRule(s, c)
    case 'payDebt': return applyCampaign(s, c)
    case 'choose': return applyChoice(s, c)
    case 'collect': case 'collectAll': case 'buyPerk': case 'dropPerk': case 'setShowcase': return applyStars(s, c)
    case 'showRelic': case 'buyPlace': case 'seenRelics': return applyRelics(s, c)
    case 'hire': case 'buildGolem': case 'dismiss': case 'setJob': case 'setPriorities': case 'setCraft': case 'setHidden': case 'setLeaveHaggles': case 'talent': case 'answer': case 'bonus': case 'setMeals': case 'setTurns': return applyHelper(s, c)
    case 'refit': case 'widen': case 'setPlace': case 'planAsIs': case 'clearPlan': return applyStand(s, c)
    case 'feed': case 'setFeeding': return applyCellar(s, c)
    case 'equip': case 'unequip': case 'sendMission': case 'chooseMission': return applyChampion(s, c)
    case 'bidLot': case 'fillOrder': case 'takeSwing': case 'appraise': case 'buyFind': return applyOpportunity(s, c)
    case 'readPrices': case 'buyStall': case 'buyOut': case 'handBack': case 'setFollow': case 'setFollowFloor': return applyRival(s, c)
    case 'rentNight': case 'fillNight': case 'sellNight': case 'stockNight': case 'unstockNight': case 'setNightPrice': case 'setNightAuto': return applyNight(s, c)
    default: return applyWorld(s, c)
  }
}
