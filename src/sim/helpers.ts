import { byId, isItem, ITEMS } from './catalog'
import { effect } from './cellar'
import { classOf, suits } from './classes'
import { hash } from './folk'
import { relicCraft } from './relics'
import { core, perk, showcased } from './stars'
import { applyWorldOrder, atCounter, letGo, sellsToYou, whereIs } from './shop'
import { dailyBills, wageOf } from './costs'
import { craftSpot, make, made, MARK, missing, PARTS_COST, RECIPES, useMaterials } from './craft'
import { sell } from './customers'
import { BESIDE, browseSpot, GUARD_SPOT, PLINTHS, type Point, RACK_SPOT, REST_SPOTS, TILL_SPOTS } from './layout'
import { post } from './ledger'
import { log } from './log'
import { marketPrice, wholesalePrice } from './market'
import { hasWorkshop, route } from './paths'
import { between, pick, rand, randInt } from './rng'
import { floorPrice, listPrice } from './rules'
import { clamp, dayOf, nextId } from './state'
import { addStock, available, release, space, takeStock } from './stock'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'
import { applyGoblin, briskness, comesDouble, craftBonus, goblinNight, type GoblinCommand, guardOf, isOff, isStrong, jobOf, knows, learn, loadOf, MEALS, needsNone, newSoul, PATTER, quickness, slipOf, SOOTHE, someone, type Soul, soulFits, STRONG } from './goblins'
import { fillPlan, fillShelf, freeFor, holds, misplaced, planned, planShelf, takes } from './stands'
import { type Customer, incoming, inStore, onShelves, type Pile, settle, tidy } from './world'

export const JOBS = ['carry', 'counter', 'craft', 'repair'] as const
export type Job = (typeof JOBS)[number]
export type Task =
  | { do: 'take'; crate: string } | { do: 'fetch'; item: string } | { do: 'shelve'; shelf: number } | { do: 'stow' } | { do: 'clear'; shelf: number; item: string }
  | { do: 'serve'; customer: string } | { do: 'craft'; item: string } | { do: 'repair'; helper: string } | { do: 'wait' }
export const BODIES = ['porter', 'smith', 'guardian'] as const
export type Body = (typeof BODIES)[number]
export const bodyOf = (h: Helper): Body => h.body ?? 'porter'
/** What each body is built for. It does its own job or rests. */
export const BODY: Record<Body, { name: string; text: string; job: Helper['job']; speed: number; load: number; cost: number }> = {
  porter: { name: 'Porter', text: 'Unloads the cart, so orders cost 5% less. Carries 30 goods at once and fills several shelves in one trip', job: 'carry', speed: 1.5, load: 30, cost: 320 },
  smith: { name: 'Smith', text: 'Works through your craft list by day, and makes up to 3 more goods every night', job: 'craft', speed: 1.3, load: 12, cost: 700 },
  guardian: { name: 'Guardian', text: 'Makes the shop safe: 12% more customers. They wait 25% longer in the queue, and champions lose gear half as often. A second one adds nothing', job: 'guard', speed: 1.3, load: 12, cost: 400 },
}
export interface Helper {
  id: string
  kind: 'goblin' | 'golem'
  /** What a golem was built for. Goblins have none, and golems from older saves are porters. */
  body?: Body
  name: string
  look: number
  quirk: string
  job: Job | 'guard' | 'any' | 'rest'
  /** Metres per tick, units per trip, and chance of a mistake per job. */
  speed: number
  load: number
  error: number
  wage: number
  hands: Pile | null
  /** What a porter carries besides. It comes to hand when the first is gone. */
  more?: Pile[]
  /** The last day a mended golem is strong. */
  strong?: number
  task: Task | null
  path: Point[]
  t0: number
  t1: number
  until: number
  fuel: number
  wear: number
  stopped: '' | 'coal' | 'worn'
  since: number
  done: number
  /** Estimated gold their work was worth, and what they cost beyond wages. */
  worth: number
  spent: number
  soul: Soul
}
export type HelperCommand = GoblinCommand
  | { type: 'hire'; id: string } | { type: 'buildGolem'; body: Body } | { type: 'dismiss'; helper: string }
  | { type: 'setJob'; helper: string; job: Helper['job'] } | { type: 'setPriorities'; order: Job[] }
  | { type: 'setCraft'; item: string; target: number } | { type: 'setHidden'; item: string; hidden: boolean } | { type: 'setLeaveHaggles'; on: boolean }

export const HIRE_FEE = 40
/** Working ticks per piece of coal, and wear per working tick. */
const COAL_TICKS = 360, WEAR = 0.05
/** Gold a golem needs to mend itself overnight, with one coal. */
export const NIGHT_PARTS = 6
/** Less wear than this is left for another night. */
export const LIGHT = 15
/** What a smith makes while you sleep, and how much a tuner adds. */
export const NIGHT_WORK = 3, TUNED = 2
/** How fast golems wear down while they work, in points of 100 a tick. */
export const wearOf = (s: GameState) => WEAR * (has(s, 'plating') ? 0.6 : 1) * (has(s, 'embers') ? 0.5 : 1) * (someone(s, 'tuner') ? 0.5 : 1) * (1 - perk(s.world, 'joints'))
/** How fast golems walk and work, before mending. */
const built = (s: GameState) => (has(s, 'plating') ? 1.2 : 1) * (1 + perk(s.world, 'joints'))
export const golemPace = (s: GameState) => built(s) * (has(s, 'embers') ? STRONG : 1)
const vigour = (s: GameState, h: Helper) => (h.kind === 'golem' ? built(s) * (isStrong(s, h) ? STRONG : 1) : 1)
export const golemsOf = (s: GameState) => s.world!.helpers.filter(h => h.kind === 'golem')
/** Places for golems. A save with more golems than these keeps them all. */
export const plinths = (s: GameState) => ['golems', 'plinth2', 'plinth3', 'embers'].filter(id => has(s, id)).length
/** Goblins sleep in beds, and golems do not. */
export const bedsUsed = (s: GameState) => s.world!.helpers.filter(h => h.kind === 'goblin').length
/** Ticks to serve someone. */
export const serveTime = (s: GameState) => 9 * (has(s, 'abacus') ? 0.5 : 1)
/** How often a customer takes a second thing along, once helpers have counting frames. */
export const EXTRA = 0.25
/** Coal that crafting helpers leave for each working golem. */
const SPARE_COAL = 2
/** Shelves are topped up when fewer than this many are left. */
const LOW = 5
/** And goods without a plan are left at that once this many are out. */
const FULL = 10

interface Quirk { name: string; text: string; speed?: number; load?: number; error?: number; wage?: number; price?: number; eats?: boolean }
export const QUIRKS: Record<string, Quirk> = {
  none: { name: 'Ordinary', text: 'Nothing special' },
  quick: { name: 'Quick feet', text: '25% faster', speed: 1.25, wage: 2 },
  strong: { name: 'Strong back', text: 'Carries 3 more', load: 3, wage: 2 },
  careful: { name: 'Careful', text: 'Rarely makes mistakes', error: 0.25, wage: 1 },
  charming: { name: 'Charming', text: 'Customers pay 4% more', price: 1.04, wage: 3 },
  clumsy: { name: 'Clumsy', text: 'Twice as many mistakes, but cheap', error: 2.2, wage: -4 },
  nibbler: { name: 'Nibbler', text: 'Eats a piece of food each night, but cheap', eats: true, wage: -3 },
  slow: { name: 'Daydreamer', text: '20% slower, but cheap', speed: 0.8, wage: -4 },
}
const GOBLINS = ['Grik', 'Snub', 'Mogwort', 'Pib', 'Razzle', 'Nettle', 'Skab', 'Tickle', 'Brung', 'Wizzen', 'Fidget', 'Oozle']
/** For a full hall with more at the door. */
const COUSINS = ['Mizzle', 'Gribble', 'Tatty', 'Snark', 'Burdock', 'Pockle']
const GOLEMS = ['Basalt', 'Cinder', 'Old Tom', 'Marl', 'Ingot', 'Gravel', 'Anvil', 'Dolmen', 'Flint', 'Slate', 'Boulder', 'Quarry']

function blank(s: GameState, kind: Helper['kind'], name: string): Helper {
  const at = REST_SPOTS[(s.world?.helpers.length ?? 0) % REST_SPOTS.length]
  return { id: nextId(s, 'w'), kind, name, look: randInt(s, 0, 99_999), quirk: 'none', job: 'rest', speed: 1.75, load: 5, error: 0.03, wage: 0, hands: null, task: null, path: [at], t0: s.tick, t1: s.tick, until: 0, fuel: 0, wear: 0, stopped: '', since: s.tick, done: 0, worth: 0, spent: 0, soul: newSoul() }
}
function goblin(s: GameState): Helper {
  const taken = [...s.world!.helpers, ...s.world!.candidates].map(h => h.name), left = (names: string[]) => names.filter(n => !taken.includes(n)), free = left(GOBLINS).length ? left(GOBLINS) : left(COUSINS)
  const h = blank(s, 'goblin', pick(s, free.length ? free : GOBLINS))
  h.quirk = rand(s) < 0.12 ? 'none' : pick(s, Object.keys(QUIRKS).filter(q => q !== 'none'))
  const q = QUIRKS[h.quirk], keen = between(s, 0.9, 1.12)
  h.speed = Math.round(1.75 * keen * (q.speed ?? 1) * 100) / 100
  h.load += q.load ?? 0
  h.error = Math.round(0.03 * (q.error ?? 1) * 1000) / 1000
  h.wage = Math.round(12 * keen) + (q.wage ?? 0)
  return h
}
export function refreshGoblins(s: GameState): void {
  s.world!.candidates = []
  for (let i = 0; i < 3; i++) s.world!.candidates.push(goblin(s))
}

export const has = (s: GameState, id: string) => s.upgrades.includes(id)
/** Whether a job can be given out yet, and if not, what opens it. */
export function jobLocked(s: GameState, job: Helper['job']): string {
  if (job === 'counter' && !has(s, 'training')) return 'Needs Counter training'
  if ((job === 'craft' || job === 'repair') && !has(s, 'tools')) return 'Needs Helper tools'
  if (job === 'any' && !has(s, 'overseer')) return "Needs an Overseer's bell"
  return ''
}

/** Goblins with shoes run while anyone waits at the counter. */
const RUN = 1.6, busyShop = (s: GameState) => s.world!.customers.some(c => c.place >= 0)
export const paceOf = (s: GameState, h: Helper) => h.speed * briskness(s, h) * effect(s, 'pace') * (h.kind === 'goblin' && has(s, 'shoes') ? (busyShop(s) ? RUN : 1.2) : 1) * vigour(s, h) * (has(s, 'plating') ? 1 : 1 - 0.4 * clamp((h.wear - 50) / 50, 0, 1))
/** Where a golem stands when idle. Beyond the plinths they wait among the goblins. */
function plinthOf(s: GameState, h: Helper): Point {
  const i = golemsOf(s).indexOf(h)
  return [...PLINTHS, BESIDE][i] ?? REST_SPOTS[i % REST_SPOTS.length]
}
const at = (s: GameState, h: Helper): Point => { const p = whereIs(h, s.tick); return [p.x, p.z] }

export function applyHelper(s: GameState, c: HelperCommand): Result {
  const w = s.world!
  switch (c.type) {
    case 'talent': case 'answer': case 'bonus': case 'setMeals': case 'setTurns': return applyGoblin(s, c)
    case 'hire': case 'buildGolem': {
      if (c.type === 'hire' && !has(s, 'nook')) return fail('Make a goblin nook first, so they have somewhere to sleep.')
      if (c.type === 'buildGolem' && !has(s, 'golems')) return fail('You do not know how to build golems yet.')
      const golem = c.type === 'buildGolem', body = golem ? c.body : 'porter'
      if (!BODIES.includes(body)) return fail('Nobody knows how to build that.')
      if (golem ? golemsOf(s).length >= plinths(s) : bedsUsed(s) >= w.slots) return fail(golem ? 'There is no free plinth.' : 'There is no free bed.')
      const h = golem ? null : w.candidates.find(x => x.id === c.id)
      if (!golem && !h) return fail('That goblin has already gone.')
      const cost = golem ? BODY[body].cost : HIRE_FEE
      if (s.gold < cost) return fail('Not enough gold.')
      const next = h ?? { ...blank(s, 'golem', pick(s, GOLEMS.filter(n => !w.helpers.some(x => x.name === n)))), body, speed: BODY[body].speed, load: BODY[body].load, error: 0, fuel: COAL_TICKS }
      w.candidates = w.candidates.filter(x => x !== h)
      const spot = REST_SPOTS[w.helpers.length % REST_SPOTS.length]
      w.helpers.push(next)
      Object.assign(next, { path: [golem ? plinthOf(s, next) : spot], t0: s.tick, t1: s.tick, since: s.tick, job: golem ? BODY[body].job : 'carry' })
      // With an order book it never has to stand still for want of coal. The rule can be changed like any other.
      if (golem && !has(s, 'embers')) s.rules.restock.coal ??= { target: 8, maxPrice: Math.ceil(byId('coal').basePrice * 1.5) }
      post(s, -cost, { kind: 'upgrade', ref: next.id, note: golem ? `Built ${next.name}` : `Hired ${next.name}` })
      log(s, 'good', golem ? `${next.name} opens its eyes` : `${next.name} joined the shop`, -cost)
      return OK
    }
    case 'dismiss': {
      const h = w.helpers.find(x => x.id === c.helper)
      if (!h) return fail('That helper is no longer here.')
      putLoadDown(s, h)
      w.helpers = w.helpers.filter(y => y !== h)
      log(s, 'info', `${h.name} left the shop`)
      return OK
    }
    case 'setJob': {
      const h = w.helpers.find(x => x.id === c.helper)
      if (!h) return fail('That helper is no longer here.')
      if (h.kind === 'golem') {
        if (c.job !== 'rest' && c.job !== BODY[bodyOf(h)].job) return fail(`A ${bodyOf(h)} is not built for that.`)
      } else {
        if (![...JOBS, 'any', 'rest'].includes(c.job)) return fail('Unknown job.')
        const locked = jobLocked(s, c.job)
        if (locked) return fail(`${locked}.`)
      }
      h.job = c.job
      return OK
    }
    case 'setPriorities':
      if (!Array.isArray(c.order) || c.order.length !== JOBS.length || !JOBS.every(j => c.order.includes(j))) return fail('Every job must be listed once.')
      w.priorities = [...c.order]
      return OK
    case 'setCraft': {
      const target = wholeNumber(c.target, 0, 99)
      if (target === null) return fail('Target must be a whole number from 0 to 99.')
      if (!isItem(c.item) || !byId(c.item).recipe) return fail('There is no recipe for that.')
      if (target) w.crafts[c.item] = target
      else delete w.crafts[c.item]
      return OK
    }
    case 'setHidden':
      if (!isItem(c.item)) return fail('Unknown item.')
      if (c.hidden) w.hidden[c.item] = true
      else delete w.hidden[c.item]
      return OK
    case 'setLeaveHaggles': w.leaveHaggles = !!c.on; return OK
  }
}

// What there is to do

const others = (s: GameState, h: Helper) => s.world!.helpers.filter(x => x !== h)
const load = (h: Helper): Pile[] => (h.hands ? [h.hands, ...(h.more ?? [])] : [])
/** A shelf that can take this item now, topping up where it already stands. Only for goods without a place in the plan. */
function shelfWith(s: GameState, item: string): number {
  const w = s.world!
  const same = w.shelves.findIndex((x, i) => takes(w.stands[i], item) && x.some((p, k) => p?.item === item && p.qty < holds(w.stands[i]) && !w.stands[i].plan[k]))
  return same >= 0 ? same : onShelves(s, item) ? -1 : w.shelves.findIndex((_, i) => freeFor(w, i, item))
}
/** Goods the player hides, and materials for what helpers are told to craft. A place in the plan comes before both. */
export const keptBack = (s: GameState, item: string) => !planned(s.world!, item) && (!!s.world!.hidden[item] || Object.keys(s.world!.crafts).some(id => item in byId(id).recipe!))
/** `gone` is how full a planned place may still be. */
const wanted = (s: GameState, h: Helper, item: string, gone = 0.5) =>
  (planned(s.world!, item) ? planShelf(s.world!, item, gone) >= 0 : !keptBack(s, item) && onShelves(s, item) < LOW && shelfWith(s, item) >= 0) && !others(s, h).some(x => load(x).some(p => p.item === item) || (x.task?.do === 'fetch' && x.task.item === item))

const inTheWay = (s: GameState, shelf: number, slot: number) => { const p = s.world!.shelves[shelf][slot]; return !!p && (keptBack(s, p.item) || misplaced(s.world!, shelf, slot)) }

function carry(s: GameState, h: Helper): Task | null {
  const w = s.world!, goals = new Set(others(s, h).map(x => (x.task?.do === 'take' ? x.task.crate : '')))
  if (h.hands) {
    const goal = ({ item }: Pile) => (planned(w, item) ? planShelf(w, item) : keptBack(s, item) || onShelves(s, item) >= FULL ? -1 : shelfWith(s, item))
    // Whatever has a place goes there first, and the rest to the storeroom.
    const piles = load(h), next = piles.find(p => goal(p) >= 0)
    if (next && h.more) { h.hands = next; h.more = piles.filter(p => p !== next) }
    const shelf = next ? goal(next) : -1
    return shelf >= 0 ? { do: 'shelve', shelf } : { do: 'stow' }
  }
  const free = w.crates.filter(c => !goals.has(c.id))
  const urgent = free.find(c => wanted(s, h, c.item))
  if (urgent) return { do: 'take', crate: urgent.id }
  // The emptiest goods come first, cheapest to miss last.
  const store = Object.keys(s.stock).filter(id => inStore(s, id) > 0 && wanted(s, h, id)).sort((a, b) => onShelves(s, a) - onShelves(s, b) || byId(b).basePrice - byId(a).basePrice || (a < b ? -1 : 1))
  if (store.length) return { do: 'fetch', item: store[0] }
  if (free.length) return { do: 'take', crate: free[0].id }
  // Last of all, what should not be on show, or stands in a place meant for something else, is taken away.
  for (const [shelf, slots] of w.shelves.entries()) for (const [i, p] of slots.entries()) if (p && inTheWay(s, shelf, i) && !others(s, h).some(x => x.task?.do === 'clear' && x.task.shelf === shelf)) return { do: 'clear', shelf, item: p.item }
  // With time to spare, planned places are topped up before half is gone.
  const spare = Object.keys(s.stock).find(id => planned(w, id) && inStore(s, id) > 0 && wanted(s, h, id, 0.75))
  return spare ? { do: 'fetch', item: spare } : null
}
function counter(s: GameState, h: Helper): Task | null {
  const c = atCounter(s)
  if (!c || c.haggle || others(s, h).some(x => x.task?.do === 'serve')) return null
  return c.haggles && s.world!.leaveHaggles && c.until - s.tick > 35 + (someone(s, 'soother') ? SOOTHE : 0) + (c.gone ? c.until - c.gone : 0) ? null : { do: 'serve', customer: c.id }
}
/** Whether helpers lack something to make this. They leave golems their coal, and each other what they are about to use. */
export function short(s: GameState, id: string, busy: string[] = []): boolean {
  if (missing(s, id)) return true
  const golems = has(s, 'embers') ? 0 : s.world!.helpers.filter(h => h.kind === 'golem' && h.job !== 'rest').length
  return Object.entries(byId(id).recipe!).some(([m, n]) => inStore(s, m) - busy.reduce((a, b) => a + (byId(b).recipe![m] ?? 0), 0) - (m === 'coal' ? golems * SPARE_COAL : 0) < n)
}
function craft(s: GameState, h: Helper): Task | null {
  const next = hasWorkshop(s) && toMake(s, others(s, h).flatMap(x => (x.task?.do === 'craft' ? [x.task.item] : [])))
  return next ? { do: 'craft', item: next } : null
}
/** What the craft list lacks most and there are materials for, besides what others are busy with. */
function toMake(s: GameState, busy: string[]): string | undefined {
  // The emptiest goes first, so a long list is not stuck on whatever stands at its top.
  const filled = (id: string) => ((s.stock[id]?.qty ?? 0) + busy.filter(b => b === id).length) / s.world!.crafts[id]
  return RECIPES.filter(i => s.world!.crafts[i.id] && filled(i.id) < 1 && !short(s, i.id, busy)).sort((a, b) => filled(a.id) - filled(b.id))[0]?.id
}
function repair(s: GameState, h: Helper): Task | null {
  if (h.kind === 'golem' || (s.gold < PARTS_COST && !knows(h, 'scrounger'))) return null
  // Worn ones first, then whoever would be stronger for it today.
  const g = others(s, h).filter(x => x.kind === 'golem' && (x.wear >= 50 || (x.job !== 'rest' && bodyOf(x) !== 'guardian' && !isStrong(s, x))) && !others(s, h).some(y => y.task?.do === 'repair' && y.task.helper === x.id)).sort((a, b) => b.wear - a.wear)[0]
  return g ? { do: 'repair', helper: g.id } : null
}
const FIND: Record<Job, (s: GameState, h: Helper) => Task | null> = { carry, counter, craft, repair }

function decide(s: GameState, h: Helper): Task | null {
  // Whatever the job, full hands are emptied first.
  if (h.hands) return carry(s, h)
  if (h.job === 'rest' || isOff(s, h)) return null
  for (const job of h.job === 'any' ? s.world!.priorities : [h.job]) {
    if (job === 'guard' || (h.kind === 'goblin' && jobLocked(s, job))) continue
    const t = FIND[job](s, h)
    if (t) return t
  }
  return null
}

function placeOf(s: GameState, h: Helper, t: Task): Point | null {
  const w = s.world!
  switch (t.do) {
    case 'take': { const c = w.crates.find(x => x.id === t.crate); return c ? [c.x, c.z] : null }
    case 'fetch': case 'stow': return RACK_SPOT
    case 'shelve': case 'clear': return browseSpot(t.shelf, 0.6)
    case 'serve': return TILL_SPOTS[w.helpers.indexOf(h) % TILL_SPOTS.length]
    case 'craft': return craftSpot(t.item)
    case 'repair': { const g = w.helpers.find(x => x.id === t.helper); return g ? at(s, g) : null }
    case 'wait': return h.kind === 'golem' ? (h === guardOf(s) ? GUARD_SPOT : plinthOf(s, h)) : h.job === 'counter' && !isOff(s, h) ? TILL_SPOTS[w.helpers.indexOf(h) % TILL_SPOTS.length] : REST_SPOTS[w.helpers.indexOf(h) % REST_SPOTS.length]
  }
}
/** Ticks of work once there. */
function workOf(s: GameState, h: Helper, t: Task): number {
  const slow = 1 / vigour(s, h)
  if (t.do === 'serve') return Math.max(1, Math.round(serveTime(s) * slow * quickness(h, 'counter')))
  if (t.do === 'craft') return Math.round((24 + byId(t.item).basePrice * 0.25) * slow * quickness(h, 'craft'))
  if (t.do === 'repair') return Math.round(45 * quickness(h, 'repair'))
  return t.do === 'wait' ? 0 : 2
}

function go(s: GameState, h: Helper, t: Task): boolean {
  const to = placeOf(s, h, t)
  if (!to) return false
  const from = at(s, h)
  const way = Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.15 ? [] : route(s, from, to)
  if (t.do === 'wait' && !way.length) return false
  h.path = [from, ...way]
  let d = 0
  for (let i = 1; i < h.path.length; i++) d += Math.hypot(h.path[i][0] - h.path[i - 1][0], h.path[i][1] - h.path[i - 1][1])
  h.t0 = s.tick
  h.t1 = s.tick + Math.ceil(d / paceOf(s, h))
  h.until = h.t1 + workOf(s, h, t)
  h.task = t
  return true
}

function pickUp(s: GameState, h: Helper, from: Pile): void {
  const n = Math.min(loadOf(s, h), from.qty)
  h.hands = { item: from.item, qty: n }
  from.qty -= n
}
/** A porter adds whatever else is near and still fits. */
function pickUpMore(s: GameState, h: Helper, from: Pile): void {
  const free = loadOf(s, h) - load(h).reduce((a, p) => a + p.qty, 0), n = Math.min(free, from.qty)
  if (n < 1) return
  const same = load(h).find(p => p.item === from.item)
  if (same) same.qty += n
  else (h.more ??= []).push({ item: from.item, qty: n })
  from.qty -= n
}
/** How many of this still fit where it belongs. */
const lacking = (s: GameState, item: string) => (planned(s.world!, item)
  ? s.world!.stands.reduce((a, st, i) => a + st.plan.reduce((b, plan, k) => { const p = s.world!.shelves[i][k]; return b + (plan?.item === item && (!p || p.item === item) ? Math.max(0, plan.keep - (p?.qty ?? 0)) : 0) }, 0), 0)
  : FULL - onShelves(s, item))
/** From the storeroom a porter takes just what the shelves lack, for as many of them as it can carry. */
function fetchAll(s: GameState, h: Helper, first: string): void {
  pickUp(s, h, { item: first, qty: Math.min(inStore(s, first), Math.max(1, lacking(s, first))) })
  // New goods need a free place each, so no more kinds are taken along than there are places.
  const w = s.world!, fresh = (id: string) => !planned(w, id) && !onShelves(s, id)
  let places = w.shelves.reduce((a, x, i) => a + x.filter((p, k) => !p && !w.stands[i].plan[k]).length, 0) - (fresh(first) ? 1 : 0)
  for (const id of Object.keys(s.stock).filter(id => id !== first && inStore(s, id) > 0 && wanted(s, h, id, 0.75)).sort((a, b) => onShelves(s, a) - onShelves(s, b) || (a < b ? -1 : 1))) {
    if (fresh(id) && --places < 0) continue
    pickUpMore(s, h, { item: id, qty: Math.min(inStore(s, id), lacking(s, id)) })
  }
}
/** One unit slips out of a goblin's fingers. */
function drop(s: GameState, h: Helper): void {
  const { item } = h.hands!
  h.hands!.qty--
  tidy(s.world!)
  const cogs = takeStock(s, item, 1)
  post(s, 0, { kind: 'broken', item, qty: 1, cogs, clerk: h.id, note: `${h.name} broke ${byId(item).name}` })
  settle(s, item)
  h.worth -= cogs
  log(s, 'bad', `${h.name} broke ${byId(item).name}`, -Math.round(cogs))
}

function finish(s: GameState, h: Helper, t: Task): void {
  const w = s.world!, slip = h.error > 0 && rand(s) < slipOf(h, jobOf(t))
  switch (t.do) {
    case 'take': { const c = w.crates.find(x => x.id === t.crate); if (!c) return; pickUp(s, h, c)
      if (bodyOf(h) === 'porter' && h.kind === 'golem') { const goals = others(s, h).map(x => (x.task?.do === 'take' ? x.task.crate : '')); for (const x of w.crates) if (x !== c && !goals.includes(x.id) && Math.hypot(x.x - c.x, x.z - c.z) < 1.7) pickUpMore(s, h, x) }
      tidy(w); if (slip) drop(s, h); break }
    case 'fetch': { const n = inStore(s, t.item); if (n < 1) return; if (h.kind === 'golem' && bodyOf(h) === 'porter') fetchAll(s, h, t.item); else pickUp(s, h, { item: t.item, qty: n }); if (slip) drop(s, h); break }
    case 'stow': h.hands = null; tidy(w); break
    case 'clear': { const p = w.shelves[t.shelf].find((x, i) => x?.item === t.item && inTheWay(s, t.shelf, i)); if (!p) return; pickUp(s, h, p); tidy(w); break }
    case 'shelve': {
      if (!h.hands) return
      const { item, qty } = h.hands, left = planned(w, item) ? fillPlan(w, t.shelf, item, qty) : fillShelf(w, t.shelf, item, qty)
      h.hands.qty = left
      tidy(w)
      if (left === qty) return
      h.worth += (qty - left) * Math.max(0, marketPrice(s, item) - wholesalePrice(s, item)) * 0.4
      break
    }
    case 'serve': {
      const c = atCounter(s)
      if (c?.id !== t.customer || c.haggle) return
      sellFor(s, h, slip)
      break
    }
    case 'craft':
      if (missing(s, t.item)) return
      if (slip) {
        const cogs = useMaterials(s, t.item)
        post(s, 0, { kind: 'broken', item: t.item, qty: 0, cogs, clerk: h.id, note: `${h.name} ruined ${byId(t.item).name}` })
        h.worth -= cogs
        log(s, 'bad', `${h.name} ruined ${byId(t.item).name}`, -Math.round(cogs))
      } else {
        const cost = Object.entries(byId(t.item).recipe!).reduce((a, [m, n]) => a + s.stock[m].avgCost * n, 0)
        const twice = comesDouble(s, h) && space(s) > 0
        if (needsNone(s, h) && space(s) > 0) made(s, t.item, 0, (has(s, 'mark') ? MARK : 0) + craftBonus(s, h))
        else make(s, t.item, (has(s, 'mark') ? MARK : 0) + craftBonus(s, h))
        relicCraft(s, false)
        if (twice) { made(s, t.item, 0, 0); log(s, 'good', `${h.name} got two ${byId(t.item).name} out of one`) }
        h.worth += marketPrice(s, t.item) * 0.7 - cost
        log(s, 'info', `${h.name} made ${byId(t.item).name}`)
      }
      break
    case 'repair': {
      const g = w.helpers.find(x => x.id === t.helper)
      const parts = knows(h, 'scrounger') ? 0 : PARTS_COST
      if (!g || s.gold < parts) return
      const [ax, az] = at(s, g), [bx, bz] = at(s, h)
      // It may have walked on while they came over.
      if (Math.hypot(ax - bx, az - bz) > 1.6) return
      if (parts) post(s, -parts, { kind: 'repair', ref: g.id, note: `Parts for ${g.name}` })
      g.spent += parts
      g.wear = Math.round(g.wear * 0.25)
      g.strong = dayOf(s.tick) + (knows(h, 'oiler') ? 1 : 0)
      h.worth += 12
      log(s, 'info', `${h.name} mended ${g.name}`, ...(parts ? [-parts] : []))
      break
    }
    case 'wait': return
  }
  h.done++
  learn(s, h, t)
}

/** A helper's sale: fair enough, but no feel for haggling. */
function sellFor(s: GameState, h: Helper, slip: boolean): void {
  const c = atCounter(s)!, item = c.item!, name = byId(item).name
  release(s, item, c.qty)
  let unit = c.unit * (QUIRKS[h.quirk].price ?? 1) * (knows(h, 'silver') ? 1.08 : 1)
  if (c.haggles) {
    const most = marketPrice(s, item) * (1 + (c.fine[0] ?? 0)) * between(s, 0.9, 1.05) * effect(s, 'pay') * showcased(s.world, item) * (1 + core(s.world, 'trade'))
    if (floorPrice(s, item) > most * 1.1) { log(s, 'info', `No deal between ${h.name} and ${c.name}`); return letGo(s, c, false) }
    const push = knows(h, 'haggler') ? 1.1 : 1
    unit = Math.max(floorPrice(s, item), Math.min(unit * push, most * push))
  }
  if (slip) unit *= 0.8
  const total = Math.max(1, Math.round(unit * c.qty))
  const cost = s.stock[item].avgCost * c.qty
  sell(s, item, c.qty, total, { kind: 'sale', clerk: h.id, buyer: classOf(s, c.name), note: `${h.name} sold ${name}${slip ? ' and gave too much change' : ''}` })
  h.worth += (total - cost) * 0.4
  s.reputation = clamp(s.reputation + 0.2, 0, 100)
  log(s, slip ? 'bad' : 'sale', slip ? `${h.name} gave too much change for ${name}` : `${c.name} bought ${name}${c.qty > 1 ? ` x${c.qty}` : ''}`, total)
  if (has(s, 'abacus') || knows(h, 'patter')) another(s, h, c, item, total)
  letGo(s, c, true)
}
/** Counting frames leave time to point at the shelves: now and then a customer takes one more thing, at your price. */
function another(s: GameState, h: Helper, c: Customer, not: string, spent: number): void {
  const key = hash(`${c.id} another`)
  if ((key >>> 8) % 100 >= 100 * ((has(s, 'abacus') ? EXTRA : 0) + (knows(h, 'patter') ? PATTER : 0))) return
  const who = classOf(s, c.name), fair = (id: string) => listPrice(s, id) <= Math.min(marketPrice(s, id) * 1.2, Math.max(20, spent))
  const p = s.world!.shelves.flat().filter((p): p is Pile => !!p && p.item !== not && suits(who, p.item) && fair(p.item)).sort((a, b) => listPrice(s, b.item) - listPrice(s, a.item) || (a.item < b.item ? -1 : 1))[0]
  if (!p) return
  const { item } = p, unit = Math.round(listPrice(s, item) * effect(s, 'pay') * showcased(s.world, item)), cost = s.stock[item].avgCost
  p.qty--
  tidy(s.world!)
  sell(s, item, 1, unit, { kind: 'sale', clerk: h.id, buyer: who, note: `${h.name} also sold ${byId(item).name}` })
  settle(s, item)
  h.worth += unit - cost
  log(s, 'sale', `${c.name} also took ${byId(item).name}`, unit)
}

/** What a stopped golem holds would otherwise be out of everyone's reach. */
function putLoadDown(s: GameState, h: Helper): void {
  if (!h.hands) return
  const [x, z] = at(s, h)
  for (const p of load(h)) s.world!.crates.push({ id: nextId(s, 'b'), ...p, x, z })
  h.hands = null
  delete h.more
}

function power(s: GameState, h: Helper): boolean {
  if (h.kind !== 'golem') return true
  h.stopped = h.wear >= 100 ? 'worn' : ''
  if (h.stopped) { putLoadDown(s, h); return false }
  if (h.fuel > 0 || has(s, 'embers') || (!h.hands && (h.job === 'rest' || (h.job === 'guard' && guardOf(s) !== h)))) return true
  // From the storeroom or straight out of a crate, or one that stopped could never fetch its own.
  if (available(s, 'coal') < 1) { h.stopped = 'coal'; putLoadDown(s, h); return false }
  const cost = takeStock(s, 'coal', 1)
  settle(s, 'coal')
  post(s, 0, { kind: 'coal', item: 'coal', qty: 1, cogs: cost, ref: h.id, note: `Coal for ${h.name}` })
  h.spent += cost
  h.fuel = COAL_TICKS * (someone(s, 'tuner') ? 2 : 1)
  return true
}

/** Orders what your rules ask for, keeping enough gold back for tonight's bills. */
export function orderBook(s: GameState): void {
  if (!has(s, 'orderbook')) return
  // Coal first: with a full storeroom and no coal, golems would never move again.
  for (const id of ['coal', ...ITEMS.map(i => i.id).filter(x => x !== 'coal')]) {
    const r = s.rules.restock[id]
    if (!r || !sellsToYou(s, id)) continue
    const price = wholesalePrice(s, id), coming = s.world!.deliveries.reduce((a, d) => a + (d.item === id ? d.qty : 0), 0)
    const short = r.target - (s.stock[id]?.qty ?? 0) - coming
    if (price > r.maxPrice || short < Math.max(1, r.target / 3)) continue
    const qty = Math.min(short, space(s) - incoming(s), Math.floor((s.gold - dailyBills(s)) / price))
    if (qty > 0) applyWorldOrder(s, id, qty)
  }
}

/** A night owl fills the shelves from the storeroom while everyone sleeps. */
const OWL = 30
function nightOwl(s: GameState, h: Helper): void {
  const w = s.world!
  let left = OWL
  for (const { id: item } of ITEMS) for (let n = 0; n < 40 && left > 0; n++) {
    const have = Math.min(left, inStore(s, item)), plan = planned(w, item)
    const shelf = have < 1 ? -1 : plan ? planShelf(w, item) : keptBack(s, item) || onShelves(s, item) >= FULL ? -1 : shelfWith(s, item)
    if (shelf < 0) break
    const qty = plan ? have : Math.min(have, FULL - onShelves(s, item)), over = plan ? fillPlan(w, shelf, item, qty) : fillShelf(w, shelf, item, qty)
    if (over === qty) break
    left -= qty - over
  }
  // Something you already sell, that nobody will miss.
  const finds = ITEMS.filter(i => inStore(s, i.id) + onShelves(s, i.id) > 0 && i.basePrice >= 15 && i.basePrice <= 90)
  const n = Math.min(2, space(s) - incoming(s))
  if (!finds.length || n < 1) return
  const found = finds[hash(`${h.id} alley ${s.tick}`) % finds.length]
  addStock(s, found.id, n, 0)
  h.worth += n * wholesalePrice(s, found.id)
  log(s, 'good', `${h.name} brought home ${found.name} x${n}`)
}

/** Golems mend themselves with one coal and a little gold. Without either they wear on, and the rent comes first. */
function selfMend(s: GameState, h: Helper): void {
  if (h.wear < LIGHT) return
  const coal = !has(s, 'embers'), parts = someone(s, 'scrounger') ? 0 : NIGHT_PARTS
  if ((coal && available(s, 'coal') < 1) || s.gold < parts + dailyBills(s)) { log(s, 'info', `${h.name} could not mend itself: ${coal && available(s, 'coal') < 1 ? 'no coal' : 'not enough gold'}`); return }
  if (coal) {
    const cogs = takeStock(s, 'coal', 1)
    settle(s, 'coal')
    post(s, 0, { kind: 'coal', item: 'coal', qty: 1, cogs, ref: h.id, note: `Coal to mend ${h.name}` })
    h.spent += cogs
  }
  if (parts) post(s, -parts, { kind: 'repair', ref: h.id, note: `${h.name} mended itself` })
  h.spent += parts
  h.wear = 0
  h.stopped = ''
}
/** While you sleep, smiths go on with the craft list. */
function nightShift(s: GameState, h: Helper): void {
  let n = 0
  for (const most = NIGHT_WORK + (someone(s, 'tuner') ? TUNED : 0); n < most; n++) {
    const item = toMake(s, s.world!.helpers.flatMap(x => (x.task?.do === 'craft' ? [x.task.item] : [])))
    if (!item) break
    const cost = Object.entries(byId(item).recipe!).reduce((a, [m, k]) => a + s.stock[m].avgCost * k, 0)
    make(s, item, (has(s, 'mark') ? MARK : 0) + craftBonus(s, h))
    relicCraft(s, false)
    h.worth += marketPrice(s, item) * 0.7 - cost
    h.done++
  }
  if (n) log(s, 'good', `${h.name} made ${n} ${n === 1 ? 'thing' : 'things'} overnight`)
}

export function nightly(s: GameState): void {
  goblinNight(s)
  for (const h of golemsOf(s)) selfMend(s, h)
  for (const h of golemsOf(s)) if (bodyOf(h) === 'smith' && h.job === 'craft' && !h.stopped) nightShift(s, h)
  for (const h of s.world!.helpers) if (knows(h, 'owl') && h.job !== 'rest') nightOwl(s, h)
  for (const h of s.world!.helpers) if (QUIRKS[h.quirk].eats) {
    const food = ITEMS.filter(i => i.category === 'food' && inStore(s, i.id) + onShelves(s, i.id) > 0).sort((a, b) => a.basePrice - b.basePrice)[0]
    if (!food) continue
    const cogs = takeStock(s, food.id, 1)
    post(s, 0, { kind: 'broken', item: food.id, qty: 1, cogs, clerk: h.id, note: `${h.name} ate ${food.name}` })
    settle(s, food.id)
    h.spent += cogs
    log(s, 'info', `${h.name} ate ${food.name} in the night`)
  }
}

export function tickHelpers(s: GameState): void {
  if (s.tick % 60 === 0) orderBook(s)
  const burn = (h: Helper) => { if (!has(s, 'embers')) h.fuel--; h.wear = Math.min(100, h.wear + wearOf(s)) }
  for (const h of [...s.world!.helpers]) {
    // Standing guard is work too, if only a quarter as hard.
    if (s.tick % 4 === 0 && h === guardOf(s)) burn(h)
    if (s.tick < h.until) {
      if (h.kind === 'golem' && h.task?.do !== 'wait') burn(h)
      continue
    }
    if (h.task) { const t = h.task; h.task = null; finish(s, h, t) }
    if (!power(s, h)) continue
    // It holds still for whoever is on the way to mend it.
    const mender = h.kind === 'golem' && others(s, h).find(x => x.task?.do === 'repair' && x.task.helper === h.id)
    if (mender) { Object.assign(h, { task: { do: 'wait' }, path: [at(s, h)], t0: s.tick, t1: s.tick, until: Math.max(s.tick, mender.until) + 1 }); continue }
    const t = decide(s, h)
    if (!(t && go(s, h, t))) go(s, h, { do: 'wait' })
  }
}

/** Per day so far, for comparing helpers. */
export function helperStats(s: GameState, h: Helper): { jobs: number; worth: number; cost: number } {
  const days = Math.max(0.25, (s.tick - h.since) / 720)
  return { jobs: h.done / days, worth: h.worth / days, cost: wageOf(s, h) + h.spent / days }
}

const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
const isMap = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const TASKS: Record<string, (t: any, shelves: number) => boolean> = {
  take: t => typeof t.crate === 'string', fetch: t => isItem(t.item), shelve: (t, n) => Number.isInteger(t.shelf) && t.shelf >= 0 && t.shelf < n, stow: () => true, clear: (t, n) => isItem(t.item) && Number.isInteger(t.shelf) && t.shelf >= 0 && t.shelf < n,
  serve: t => typeof t.customer === 'string', craft: t => isItem(t.item) && !!byId(t.item).recipe, repair: t => typeof t.helper === 'string', wait: () => true,
}
function helperFits(h: any, shelves: number): boolean {
  return isMap(h) && soulFits(h.soul) && ['id', 'name'].every(k => typeof h[k] === 'string') && (h.kind === 'goblin' || h.kind === 'golem') && Object.hasOwn(QUIRKS, String(h.quirk)) && [...JOBS, 'guard', 'any', 'rest'].includes(h.job as Job)
    && ['look', 'speed', 'load', 'error', 'wage', 't0', 't1', 'until', 'fuel', 'wear', 'since', 'done', 'worth', 'spent'].every(k => num(h[k])) && ['', 'coal', 'worn'].includes(h.stopped as string)
    && Array.isArray(h.path) && h.path.length > 0 && h.path.every(p => Array.isArray(p) && p.length === 2 && p.every(num))
    && (h.strong === undefined || num(h.strong)) && (h.more === undefined || (Array.isArray(h.more) && h.hands !== null && h.more.every((p: any) => isMap(p) && isItem(p.item as string) && num(p.qty))))
    && (h.hands === null || (isMap(h.hands) && isItem(h.hands.item as string) && num(h.hands.qty)))
    && (h.task === null || (isMap(h.task) && Object.hasOwn(TASKS, String(h.task.do)) && TASKS[String(h.task.do)](h.task, shelves)))
}
/** Golems from before they had bodies become porters. Whatever a golem cannot do, it gives up for its own job. */
export function rework(w: any): void {
  if (Array.isArray(w.helpers)) for (const h of w.helpers) if (h?.kind === 'golem') {
    if (!BODIES.includes(h.body)) Object.assign(h, { body: 'porter', speed: BODY.porter.speed, load: BODY.porter.load })
    if (h.job !== 'rest' && ([...JOBS, 'guard', 'any'] as unknown[]).includes(h.job)) h.job = BODY[h.body as Body].job
  }
}
/** Whether everything part 2 added to a save can be trusted. */
export function helpersFit(w: any): boolean {
  const all = (x: unknown, ok: (id: string, v: any) => boolean) => isMap(x) && Object.entries(x).every(([k, v]) => ok(k, v))
  return [w.helpers, w.candidates].every(x => Array.isArray(x) && x.every(h => helperFits(h, w.shelves.length))) && num(w.slots) && typeof w.leaveHaggles === 'boolean' && typeof w.turns === 'boolean' && typeof w.cousin === 'boolean' && MEALS.includes(w.meals)
    && all(w.crafts, (k, v) => isItem(k) && !!byId(k).recipe && num(v)) && all(w.hidden, k => isItem(k)) && all(w.fine, (k, v) => isItem(k) && Array.isArray(v) && v.every(num))
    && Array.isArray(w.priorities) && w.priorities.length === JOBS.length && JOBS.every(j => w.priorities.includes(j)) && (w.making === null || (isItem(w.making) && !!byId(w.making).recipe))
}
