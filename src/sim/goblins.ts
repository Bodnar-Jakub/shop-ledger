import { byId, isItem, ITEMS } from './catalog'
import { wageOf } from './costs'
import { hash } from './folk'
import type { Helper, Job, Task } from './helpers'
import { post } from './ledger'
import { log } from './log'
import { clamp, DAY, dayOf, nextId } from './state'
import { takeStock } from './stock'
import { core, perk } from './stars'
import { broke, step } from './trials'
import { fail, type GameState, OK, type Result } from './types'
import { inStore, onShelves, settle } from './world'

/** What makes a goblin someone: skills learned by working, talents, a mood, and now and then a wish. Golems have none of it. */
export interface Soul {
  /** Points earned in each job. */
  xp: Record<Job, number>
  talents: string[]
  /** 0 to 100. Only below `GRUMPY` or from `CHEERY` up does it change anything. */
  mood: number
  /** Nights worked since the last day off, and nights spent wanting to leave. */
  streak: number
  low: number
  /** The day they have off. */
  off: number
  /** When they last asked for something, and last had a bonus. */
  asked: number
  bonus: number
  ask: Ask | null
}
export interface Ask { id: string; until: number; sum: number; item: string }
export const newSoul = (): Soul => ({ xp: { carry: 0, counter: 0, craft: 0, repair: 0 }, talents: [], mood: 50, streak: 0, low: 0, off: 0, asked: -9999, bonus: -9999, ask: null })
export type Meals = (typeof MEALS)[number]
export const MEALS = ['none', 'plain', 'fine'] as const
export type GoblinCommand =
  | { type: 'talent'; helper: string; id: string } | { type: 'answer'; helper: string; yes: boolean } | { type: 'bonus'; helper: string }
  | { type: 'setMeals'; meals: Meals } | { type: 'setTurns'; on: boolean }

// Skills

/** Points for each level from 2 to 5, and what one finished task is worth. There are far fewer customers than crates. */
export const LEVELS = [60, 220, 600, 1300]
const POINTS: Record<Job, number> = { carry: 1, counter: 2.5, craft: 3, repair: 15 }
export const levelOf = (h: Helper, job: Job) => (h.kind === 'golem' ? 1 : 1 + LEVELS.filter(n => h.soul.xp[job] >= n).length)
export const jobOf = (t: Task): Job | null => (t.do === 'serve' ? 'counter' : t.do === 'craft' ? 'craft' : t.do === 'repair' ? 'repair' : t.do === 'wait' ? null : 'carry')
const DOES: Record<Job, string> = { carry: 'carrying', counter: 'serving', craft: 'crafting', repair: 'mending' }
function gainPoints(s: GameState, h: Helper, job: Job, n: number): void {
  const before = levelOf(h, job)
  h.soul.xp[job] = Math.round((h.soul.xp[job] + n * (1 + core(s.world, 'crew'))) * 100) / 100
  const now = levelOf(h, job)
  if (now > before) log(s, 'good', `${h.name} is now level ${now} at ${DOES[job]}${now === 3 || now === 5 ? ' and can learn a talent' : ''}`)
}
export function learn(s: GameState, h: Helper, t: Task): void {
  const job = jobOf(t)
  if (h.kind === 'goblin' && job) gainPoints(s, h, job, POINTS[job])
}

// Talents

export interface Talent { id: string; name: string; text: string }
export const TALENTS: { job: Job; level: number; pair: [Talent, Talent] }[] = [
  { job: 'carry', level: 3, pair: [{ id: 'pack', name: 'Pack mule', text: 'Carries 4 more, and orders cost you 5% less' }, { id: 'sure', name: 'Sure hands', text: 'Never breaks what they carry, and your goods look so well kept that customers pay 3% more' }] },
  { job: 'carry', level: 5, pair: [{ id: 'runner', name: 'Runner', text: '25% faster, and hands out leaflets on the way: 8% more customers' }, { id: 'owl', name: 'Night owl', text: 'Every night puts up to 30 goods on the shelves and brings home 2 more from the alleys' }] },
  { job: 'counter', level: 3, pair: [{ id: 'haggler', name: 'Haggler', text: 'Gets up to 10% more out of hagglers' }, { id: 'soother', name: 'Soother', text: 'Customers in the queue wait longer' }] },
  { job: 'counter', level: 5, pair: [{ id: 'patter', name: 'Patter', text: 'One more customer in five takes a second thing' }, { id: 'silver', name: 'Silver tongue', text: 'Customers they serve pay 8% more' }] },
  { job: 'craft', level: 3, pair: [{ id: 'nimble', name: 'Nimble fingers', text: 'Crafts 30% quicker, and fine pieces come twice as often' }, { id: 'neat', name: 'Measures twice', text: 'Never ruins materials, and one time in five needs none' }] },
  { job: 'craft', level: 5, pair: [{ id: 'master', name: 'Master maker', text: 'What they make is worth 10% more' }, { id: 'double', name: 'Two at a time', text: 'One piece in six comes out double' }] },
  { job: 'repair', level: 3, pair: [{ id: 'oiler', name: 'Good as new', text: 'Golems they mend stay strong for two days, and sharp tools make what helpers craft worth 5% more' }, { id: 'scrounger', name: 'Scrounger', text: 'Golems mend overnight without gold, parts cost them nothing, and they sell scrap for 40 gold every night' }] },
  { job: 'repair', level: 5, pair: [{ id: 'tuner', name: 'Tuner', text: 'All golems wear down and burn coal half as fast, and smiths make 2 more goods every night' }, { id: 'winder', name: 'Winder', text: 'All golems walk 20% faster, and porters carry 10 more' }] },
]
const ALL_TALENTS = TALENTS.flatMap(t => t.pair)
export const talentOf = (id: string) => ALL_TALENTS.find(t => t.id === id)!
export const knows = (h: Helper, id: string) => h.soul.talents.includes(id)
export const someone = (s: GameState, id: string) => s.world!.helpers.some(h => knows(h, id))
/** Talents they may learn now. */
export const openTalents = (h: Helper) => TALENTS.filter(t => levelOf(h, t.job) >= t.level && !t.pair.some(p => knows(h, p.id)))

// Mood

export const GRUMPY = 35, CHEERY = 70, LEAVING = 20
export const moodName = (m: number) => (m < LEAVING ? 'About to leave' : m < GRUMPY ? 'Grumpy' : m >= CHEERY ? 'Cheerful' : 'Content')
export const BONUS = 25
const BONUS_DAYS = 3
export const isOff = (s: GameState, h: Helper) => h.soul.off === dayOf(s.tick)
export const cheer = (h: Helper, by: number) => { h.soul.mood = clamp(h.soul.mood + by, 0, 100) }

// What skills, talents and mood change

export const briskness = (s: GameState, h: Helper) => h.kind === 'golem' ? (someone(s, 'winder') ? 1.2 : 1)
  : (1 + 0.05 * (levelOf(h, 'carry') - 1)) * (knows(h, 'runner') ? 1.25 : 1) * (h.soul.mood < GRUMPY ? 0.85 : h.soul.mood >= CHEERY ? 1.1 : 1)
const bodyIsPorter = (h: Helper) => h.kind === 'golem' && (h.body ?? 'porter') === 'porter'
export const loadOf = (s: GameState, h: Helper) => h.load + (knows(h, 'pack') || (bodyIsPorter(h) && someone(s, 'winder')) ? (h.kind === 'golem' ? 10 : 4) : 0)
/** Chance of a mistake at a job. */
export function slipOf(h: Helper, job: Job | null): number {
  if (!h.error || !job || (job === 'carry' && knows(h, 'sure')) || (job === 'craft' && knows(h, 'neat'))) return 0
  return h.error * 0.85 ** (levelOf(h, job) - 1) * (h.soul.mood < GRUMPY ? 1.5 : 1)
}
/** Share of the usual time a job takes them. */
export const quickness = (h: Helper, job: Job) => (1 - 0.08 * (levelOf(h, job) - 1)) * (job === 'craft' && knows(h, 'nimble') ? 0.7 : 1)

// Golems have no soul, but goblins and doors depend on them

/** How much faster a golem is on a strong day. */
export const STRONG = 1.4
/** A freshly mended golem is stronger until the day turns. With everburning coal it always is. */
export const isStrong = (s: GameState, h: Helper) => h.kind === 'golem' && h.body !== 'guardian' && (s.upgrades.includes('embers') || (h.strong ?? 0) >= dayOf(s.tick))
/** The guardian at the door. A second one waits its turn: two change nothing further. */
export const guardOf = (s: GameState) => s.world?.helpers.find(h => h.kind === 'golem' && h.body === 'guardian' && h.job === 'guard' && !h.stopped)
/** Customers in the queue wait this much longer with a guardian about, and this many more come to a shop that looks safe. */
export const CALM = 1.25, SAFE = 1.12
/** A porter at work unloads the cart itself, which takes this off every order. A second one adds nothing. */
export const UNLOADS = 0.05
export const porterOf = (s: GameState) => s.world?.helpers.find(h => bodyIsPorter(h) && h.job === 'carry' && !h.stopped)
/** Notes what the guardian saved you, in gold. */
export function saved(s: GameState, gold: number): void {
  const g = guardOf(s)
  if (g) { g.done++; g.worth += Math.max(0, gold) }
}
export const SOOTHE = 40
/** Extra worth of what they make. Practised hands sometimes make something fine. */
export const craftBonus = (s: GameState, h: Helper) =>
  (knows(h, 'master') ? 0.1 : 0) + (someone(s, 'oiler') ? 0.05 : 0) + (h.kind === 'goblin' && (hash(`${h.id} fine ${s.crafted}`) >>> 8) % 100 < (knows(h, 'nimble') ? 12 : 6) * (levelOf(h, 'craft') - 1) ? 0.15 : 0)
export const comesDouble = (s: GameState, h: Helper) => knows(h, 'double') && (hash(`${h.id} double ${s.crafted}`) >>> 8) % 6 === 0
/** Whether a careful goblin gets by without using up materials this time. */
export const needsNone = (s: GameState, h: Helper) => knows(h, 'neat') && (hash(`${h.id} none ${s.crafted}`) >>> 8) % 5 === 0
export const PATTER = 0.2, SCRAP = 40
/** What talents change for the whole shop. More goblins with the same one change nothing further. */
export const crewEffect = (s: GameState, what: string) => (what === 'pay' && someone(s, 'sure') ? 1.03 : what === 'visits' ? (someone(s, 'runner') ? 1.08 : 1) * (guardOf(s) ? SAFE : 1) : 1)

// Wishes

interface Wish { yes: string; no: string; text: (h: Helper, a: Ask) => string; fits: (s: GameState, h: Helper) => boolean; cost?: (a: Ask) => number }
const PRACTICE = 60
export const WISHES: Record<string, Wish> = {
  raise: { text: h => `${h.name} wants 2 more gold a night.`, yes: 'Agree: mood +15', no: 'Refuse: mood -10', fits: (_, h) => h.soul.mood < GRUMPY || h.done > 300 },
  cousin: { text: h => `${h.name} has a cousin who would share a bed and work here for 3 gold a night less than usual.`, yes: 'Hire them, no fee', no: 'Not now: mood -5', fits: s => !s.world!.cousin && s.world!.helpers.length >= 2 && s.world!.candidates.length > 0 },
  broke: { text: (h, a) => `${h.name} broke ${byId(a.item).name} in the storeroom and owns up to it.`, yes: 'Forgive them: mood +10', no: 'Take it from their wage: mood -15', fits: s => !!breakable(s) },
  dayoff: { text: h => `${h.name} would like tomorrow off.`, yes: 'Let them: mood +15', no: 'Refuse: mood -8', fits: (_, h) => h.job !== 'rest' && h.soul.streak >= 3 },
  practice: { text: (h, a) => `${h.name} wants to practise ${DOES[usual(h)]} after hours, for ${a.sum} gold.`, yes: `Pay: ${PRACTICE} points`, no: 'Not now: mood -3', cost: a => a.sum, fits: (_, h) => levelOf(h, usual(h)) < 5 },
  cat: { text: (h, a) => `${h.name} found a stray cat. A basket and fish cost ${a.sum} gold.`, yes: 'Keep it: every goblin +5 mood', no: 'Send it away: mood -8', cost: a => a.sum, fits: () => true },
  purse: { text: (h, a) => `${h.name} found ${a.sum} gold under a shelf.`, yes: 'Finders keepers: mood +12', no: 'Hand it to me: mood -4', fits: () => true },
}
/** The job they are on, or the one they know best. */
const usual = (h: Helper): Job => (h.job !== 'any' && h.job !== 'rest' && h.job !== 'guard' ? h.job : (Object.keys(h.soul.xp) as Job[]).reduce((a, b) => (h.soul.xp[b] > h.soul.xp[a] ? b : a)))
/** Something in the storeroom that is a pity to lose, but no disaster. */
const breakable = (s: GameState) => ITEMS.find(i => inStore(s, i.id) > 0 && s.stock[i.id].avgCost >= 5 && s.stock[i.id].avgCost <= 40)?.id
export const wishText = (h: Helper) => WISHES[h.soul.ask!.id].text(h, h.soul.ask!)

function wish(s: GameState, h: Helper, id: string, key: number): void {
  const a: Ask = { id, until: s.tick + 2 * DAY - 60, sum: id === 'practice' ? 30 + 20 * levelOf(h, usual(h)) : id === 'cat' ? 10 : id === 'purse' ? 15 + (key >>> 6) % 26 : 0, item: '' }
  if (id === 'broke') {
    a.item = breakable(s)!
    const cogs = takeStock(s, a.item, 1)
    post(s, 0, { kind: 'broken', item: a.item, qty: 1, cogs, clerk: h.id, note: `${h.name} broke ${byId(a.item).name}` })
    settle(s, a.item)
    h.spent += cogs
    a.sum = Math.round(cogs)
  }
  h.soul.ask = a
  h.soul.asked = s.tick
  log(s, 'info', `${h.name} wants a word with you`)
}

export function applyGoblin(s: GameState, c: GoblinCommand): Result {
  const w = s.world!
  if (c.type === 'setMeals') { if (!MEALS.includes(c.meals)) return fail('Unknown meal.'); w.meals = c.meals; return OK }
  if (c.type === 'setTurns') { w.turns = !!c.on; return OK }
  const h = w.helpers.find(x => x.id === c.helper)
  if (!h || h.kind !== 'goblin') return fail('That goblin is no longer here.')
  const { soul } = h
  if (c.type === 'talent') {
    const t = openTalents(h).flatMap(x => x.pair).find(p => p.id === c.id)
    if (!t) return fail('They cannot learn that now.')
    soul.talents.push(t.id)
    log(s, 'good', `${h.name} learned ${t.name}`)
    return OK
  }
  if (c.type === 'bonus') {
    if (s.tick - soul.bonus < BONUS_DAYS * DAY) return fail(`One bonus every ${BONUS_DAYS} days is enough.`)
    if (s.gold < BONUS) return fail('Not enough gold.')
    soul.bonus = s.tick
    cheer(h, 15)
    post(s, -BONUS, { kind: 'wage', clerk: h.id, note: `Bonus for ${h.name}` })
    h.spent += BONUS
    return OK
  }
  const a = soul.ask
  if (!a) return fail('They are not asking for anything.')
  const pay = (sum: number, note: string) => { post(s, -sum, { kind: 'wage', clerk: h.id, note }); h.spent += sum }
  if (c.yes) {
    const cost = WISHES[a.id].cost?.(a) ?? 0
    if (s.gold < cost) return fail('Not enough gold.')
    if (a.id === 'raise') { h.wage += 2; cheer(h, 15) }
    if (a.id === 'cousin') {
      if (!w.candidates.length) return fail('The cousin has changed their mind.')
      w.cousin = true
      w.slots++
      const n = w.candidates.shift()!
      Object.assign(n, { t0: s.tick, t1: s.tick, since: s.tick, job: 'carry', wage: Math.max(1, n.wage - 3) })
      w.helpers.push(n)
      cheer(h, 8)
      log(s, 'good', `${n.name}, a cousin of ${h.name}, joined the shop`)
    }
    if (a.id === 'broke') cheer(h, 10)
    if (a.id === 'dayoff') { soul.off = dayOf(s.tick) + 1; cheer(h, 15) }
    if (a.id === 'practice') { pay(cost, `${h.name} practised`); soul.ask = null; gainPoints(s, h, usual(h), PRACTICE) }
    if (a.id === 'cat') { pay(cost, 'A basket for the cat'); for (const x of w.helpers) if (x.kind === 'goblin') cheer(x, 5) }
    if (a.id === 'purse') cheer(h, 12)
    step(s, 'soft', 5)
  } else {
    if (a.id === 'broke' || a.id === 'purse') { post(s, a.sum, { kind: 'wage', clerk: h.id, note: a.id === 'broke' ? `${h.name} paid for ${byId(a.item).name}` : `Gold ${h.name} found` }); if (a.id === 'broke') h.spent -= a.sum }
    broke(s, 'soft', `You turned ${h.name} down`)
    cheer(h, { raise: -10, cousin: -5, broke: -15, dayoff: -8, practice: -3, cat: -8, purse: -4 }[a.id]!)
  }
  soul.ask = null
  return OK
}

/** Supper, moods, days off and wishes, as a new day begins. */
export function goblinNight(s: GameState): void {
  const w = s.world!, today = dayOf(s.tick), crew = w.helpers.filter(h => h.kind === 'goblin')
  for (const h of crew) {
    const { soul } = h, rested = h.job === 'rest' || soul.off === today - 1
    soul.streak = rested ? 0 : soul.streak + 1
    const foods = w.meals === 'none' ? [] : ITEMS.filter(i => i.category === 'food' && !w.hidden[i.id] && inStore(s, i.id) + onShelves(s, i.id) > 0).sort((a, b) => a.basePrice - b.basePrice)
    const food = w.meals === 'fine' ? foods.at(-1) : foods[0]
    if (food) {
      const cogs = takeStock(s, food.id, 1)
      post(s, 0, { kind: 'broken', item: food.id, qty: 1, cogs, clerk: h.id, note: `${h.name} ate ${food.name} for supper` })
      settle(s, food.id)
      h.spent += cogs
    }
    const target = 50 + (food ? Math.min(30, 8 + food.basePrice * 0.8) : -15) + (rested ? 20 : 0) - Math.min(20, Math.max(0, soul.streak - 10) * 2) - (s.gold < wageOf(s, h) ? 30 : 0)
    const by = (target - soul.mood) * 0.3
    soul.mood = Math.round(clamp(soul.mood + (by < 0 ? by * (1 - perk(w, 'master')) : by), 0, 100))
    soul.low = soul.mood < LEAVING ? soul.low + 1 : 0
    if (soul.low === 1) log(s, 'bad', `${h.name} is thinking of leaving`)
    if (soul.low >= 4) {
      const at = h.path.at(-1)!
      if (h.hands) w.crates.push({ id: nextId(s, 'b'), ...h.hands, x: at[0], z: at[1] })
      w.helpers = w.helpers.filter(x => x !== h)
      log(s, 'bad', `${h.name} has had enough and left the shop`)
    }
    if (soul.ask && s.tick > soul.ask.until) { soul.ask = null; cheer(h, -5); broke(s, 'soft', `${h.name} got no answer`); log(s, 'info', `${h.name} gave up waiting for an answer`) }
  }
  const here = crew.filter(h => w.helpers.includes(h)), scrap = here.find(h => knows(h, 'scrounger'))
  if (scrap) { post(s, SCRAP, { kind: 'wage', clerk: scrap.id, note: `Scrap ${scrap.name} sold` }); scrap.worth += SCRAP }
  if (w.turns && here.length > 1 && !here.some(h => isOff(s, h))) {
    const tired = here.filter(h => h.job !== 'rest').sort((a, b) => b.soul.streak - a.soul.streak)[0]
    if (tired?.soul.streak >= 4) tired.soul.off = today
  }
  if (!here.length || here.some(h => h.soul.ask)) return
  const fed = here.find(h => h.soul.mood < GRUMPY && s.tick - h.soul.asked >= 5 * DAY)
  const key = hash(`${s.seed} wish ${today}`)
  if (fed) return wish(s, fed, 'raise', key)
  if (key % 3) return
  const h = here[(key >>> 3) % here.length], can = Object.keys(WISHES).filter(id => WISHES[id].fits(s, h))
  if (today - dayOf(h.since) >= 2) wish(s, h, can[(key >>> 9) % can.length], key)
}

// Saves

/** Gives helpers from before 2.15.0 the skill their work has earned them. */
export function ensoul(s: GameState): void {
  const w = s.world!
  if (!Array.isArray(w.helpers) || !Array.isArray(w.candidates)) return
  for (const h of [...w.helpers, ...w.candidates]) if (h && h.soul === undefined) {
    h.soul = newSoul()
    const job = usual(h)
    if (h.kind === 'goblin' && Object.hasOwn(POINTS, job)) h.soul.xp[job] = Math.round(h.done * POINTS[job]) || 0
  }
}
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
export function soulFits(x: any): boolean {
  return !!x && typeof x === 'object' && !!x.xp && (Object.keys(POINTS) as Job[]).every(j => num(x.xp[j]) && x.xp[j] >= 0) && Array.isArray(x.talents) && x.talents.every((t: unknown) => ALL_TALENTS.some(a => a.id === t))
    && ['mood', 'streak', 'low', 'off', 'asked', 'bonus'].every(k => num(x[k])) && x.mood >= 0 && x.mood <= 100
    && (x.ask === null || (!!x.ask && Object.hasOwn(WISHES, String(x.ask.id)) && num(x.ask.until) && num(x.ask.sum) && x.ask.sum >= 0 && (x.ask.id === 'broke' ? isItem(x.ask.item) : x.ask.item === '')))
}
