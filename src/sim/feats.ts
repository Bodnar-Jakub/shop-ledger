import { CATEGORIES, ITEMS } from './catalog'
import { GRUDGE } from './folk'
import { levelOf } from './goblins'
import { log } from './log'
import { CHAINS } from './missions'
import { NIGHT } from './night'
import { netByDay } from './reports'
import { rivalOpen } from './rival'
import { ALL_UPGRADES, owned } from './shop'
import { CORES, type Group, PERKS, type Stars, tierId, tierOf } from './stars'
import { dayOf } from './state'
import { newToday } from './trials'
import { fail, type GameState, OK, type Result } from './types'
import { freeSpace } from './yard'

/** Things that are counted in one pass over the whole ledger. */
interface Tally { count(kind: string): number; kinds: number; bestDay: number }
export interface Feat { id: string; group: Group; name: string; text: string; stars: number; readonly goal: number; at(s: GameState, t: Tally): number }

const TRADES = ['sale', 'haggle', 'order', 'swing', 'night']
function tally(s: GameState): Tally {
  const n = new Map<string, number>(), sold = new Set<string>()
  const add = (kind: string, item: string | undefined, count: number) => { n.set(kind, (n.get(kind) ?? 0) + count); if (item && TRADES.includes(kind)) sold.add(item) }
  for (const t of s.totals) add(t.kind, t.item, t.count)
  for (const e of s.ledger) add(e.cause.kind, e.cause.item, 1)
  return { count: k => n.get(k) ?? 0, kinds: sold.size, bestDay: netByDay(s).reduce((a, d) => Math.max(a, d.net), 0) }
}
/** The same goal at several sizes. */
const steps = (id: string, group: Group, at: Feat['at'], list: [goal: number, name: string, text: string][]): Feat[] => list.map(([goal, name, text], i) => ({ id: `${id}${i + 1}`, group, name, text, stars: 1, goal, at }))
const one = (id: string, group: Group, name: string, text: string, done: (s: GameState, t: Tally) => boolean): Feat => ({ id, group, name, text, stars: 1, goal: 1, at: (s, t) => (done(s, t) ? 1 : 0) })

const fed = (s: GameState) => Object.values(s.world!.cellar.record).reduce((a, r) => a + r!.fed, 0)
const seen = (s: GameState, k: 'jackpot' | 'curse') => Object.values(s.world!.cellar.record).reduce((a, r) => a + (r!.seen[k] ?? 0), 0)
const mine = (s: GameState) => s.haggleResults.filter(r => r.byPlayer && r.price > 0 && r.side === 'sell')

/** A tricky one, watched for elsewhere. With a goal above 1 it counts steps in a row. */
const tricky = (stars: number, id: string, group: Group, name: string, text: string, goal = 1): Feat =>
  ({ id, group, name, text, stars, goal, at: s => { const { done, run } = s.world!.trials; return done.includes(id) ? goal : goal > 1 ? run[id] ?? 0 : 0 } })
/** A tricky one that can be read off the shop. */
const plain = (stars: number, id: string, group: Group, name: string, text: string, goal: number, at: Feat['at']): Feat => ({ id, group, name, text, stars, goal, at })
const worth2 = (f: Feat): Feat => (['kinds2', 'debt3', 'fame2', 'story', 'bold'].includes(f.id) ? { ...f, stars: 2 } : f)

export const FEATS: Feat[] = ([
  ...steps('kinds', 'Trade', (_, t) => t.kinds, [[15, 'A bit of everything', 'Sell 15 different goods'], [ITEMS.length, 'One of each', `Sell all ${ITEMS.length} kinds of goods`]]),
  one('smooth', 'Trade', 'Not one complaint', 'Finish a day with 15 sales where nobody found a price too high or gave up waiting', s => s.lastStats.sales >= 15 && !s.lastStats.tooDear && !s.lastStats.leftQueue),
  ...steps('haggle', 'Trade', (_, t) => t.count('haggle'), [[10, 'Quick tongue', 'Close 10 haggles'], [250, 'Silver tongue', 'Close 250 haggles']]),
  one('limit', 'Trade', 'To the last coin', "Close a haggle yourself at exactly the customer's limit", s => mine(s).some(r => r.price === r.best)),

  ...steps('gold', 'Money', s => s.gold, [[1000, 'A full purse', 'Hold 1,000 gold'], [10_000, 'A full chest', 'Hold 10,000 gold'], [50_000, 'A full cellar', 'Hold 50,000 gold']]),
  ...steps('debt', 'Money', s => s.campaign.milestone, [[1, 'A weight lifted', 'Reach the first debt milestone'], [3, 'Over the hill', 'Reach the third debt milestone'], [5, 'Free and clear', 'Pay off the whole debt']]),

  ...steps('fame', 'Shop', s => Math.round(s.reputation), [[75, 'Well liked', 'Reach 75 reputation'], [100, 'Beloved', 'Reach 100 reputation']]),
  ...steps('age', 'Shop', s => dayOf(s.tick), [[10, 'Still open', 'Reach day 10'], [50, 'Part of the street', 'Reach day 50'], [100, 'An old name', 'Reach day 100']]),

  one('scouted', 'Down the street', 'Just looking', "Read the rival shop's prices", s => !!s.world!.rival.seen || s.world!.rival.bought !== null),
  ...steps('haul', 'Down the street', s => s.world!.rival.haul, [[1, 'A good eye', 'Buy a bargain at the market'], [100, 'First at the stalls', 'Buy 100 things at the market']]),
  one('faithful', 'Down the street', 'They like it here', 'Twenty days after the rival opens, lose no more than 4 townspeople to it', s => rivalOpen(s) && dayOf(s.tick) >= s.world!.rival.opens + 20 && s.world!.rival.won.length <= 4),
  one('buyout', 'Down the street', 'Both ends of the street', 'Buy out the rival shop', s => s.world!.rival.bought !== null),

  one('nightout', 'Down the street', 'Nothing to carry home', 'Sell 20 goods in one night market', s => s.world!.night.past.some(n => n.sold.reduce((a, r) => a + r.qty, 0) >= NIGHT.room)),
  one('nightrush', 'Down the street', 'Next, please', 'Make 15 sales in a row yourself at a night market', s => s.world!.night.past.some(n => n.top >= 15)),

  ...steps('help', 'Helpers and craft', s => s.world!.helpers.length, [[1, 'Extra hands', 'Have a helper'], [5, 'A small crew', 'Have 5 helpers at once'], [10, 'A full house', 'Have 10 helpers at once']]),
  one('golem', 'Helpers and craft', 'It moves', 'Build a golem', s => s.world!.helpers.some(h => h.kind === 'golem')),

  ...steps('feed', 'Cellar, champion and deals', fed, [[1, 'Here, eat this', 'Feed what lives in the cellar'], [50, 'An old friend', 'Feed it 50 times']]),
  one('hoard', 'Cellar, champion and deals', 'The hoard', 'Get the rarest gift from the cellar', s => seen(s, 'jackpot') > 0),
  one('cursed', 'Cellar, champion and deals', 'It bites', 'Be cursed by the cellar', s => seen(s, 'curse') > 0),
  { id: 'odds', stars: 1, group: 'Cellar, champion and deals', name: 'I know its mind', text: 'Learn the true odds for all six kinds of goods', goal: CATEGORIES.length, at: s => Object.values(s.world!.cellar.record).filter(r => r!.fed >= 12).length },
  one('bold', 'Cellar, champion and deals', 'Against the odds', 'Win a mission with a chance under 40%', s => s.missionReports.some(r => r.success && r.chance < 0.4)),
  { id: 'story', stars: 1, group: 'Cellar, champion and deals', name: 'The whole tale', text: 'Finish every story', goal: CHAINS.length, at: s => s.chain.finished.length },
  ...steps('order', 'Cellar, champion and deals', (_, t) => t.count('order'), [[1, 'Made to order', 'Fill a special order'], [25, 'Always delivers', 'Fill 25 special orders']]),

  tricky(3, 'mind', 'Trade', 'Mind reader', "Close 3 haggles in a row yourself at exactly the customer's limit", 3),
  tricky(3, 'onetrick', 'Trade', 'One-trick shop', 'Earn 1,000 profit in a day on which you sell nothing but food'),
  tricky(2, 'charity', 'Trade', 'Charity day', 'Make 30 sales in a day, each below what you paid'),
  tricky(2, 'second', 'Trade', 'Second chance', 'Make a friend of someone who held a grudge'),
  plain(2, 'oneman', 'Trade', 'One-man show', 'Serve 30 customers yourself in one day', 30, s => (s.world!.trials.done.includes('oneman') ? 30 : s.world!.trials.run.oneman ?? 0)),
  tricky(1, 'nothanks', 'Trade', 'No, thank you', 'Refuse 5 hagglers in a row', 5),
  tricky(1, 'generous', 'Trade', 'Generous to a fault', 'Sell something at half its market price or less'),

  tricky(3, 'brink', 'Money', 'On the brink', 'End 4 nights in a row below 0 gold, then one at 0 or more. The fifth night is the end of the shop', 5),
  tricky(2, 'borrowed', 'Money', 'On borrowed money', 'Owe the bank its full limit 10 nights in a row', 10),
  tricky(1, 'nothing', 'Money', 'Down to nothing', 'Have exactly 0 gold'),

  tricky(3, 'bare', 'Shop', 'Bare shelves', 'Earn 500 profit in a day without anything on a shelf'),
  tricky(3, 'hated', 'Shop', 'Hated, then loved', 'Fall to 15 reputation, then rise to 85', 2),
  tricky(2, 'themed', 'Shop', 'Themed shop', 'Keep goods on every shelf, all of one kind, for a whole day'),

  tricky(3, 'starve', 'Down the street', 'Starve the Crook', "Leave the rival's purse empty"),
  tricky(3, 'wonders', 'Down the street', 'Cabinet of wonders', 'Bring at least 20 different goods to one night market and take none home'),
  tricky(3, 'robbery', 'Down the street', 'Daylight robbery', 'Bring at least 20 goods to a night market, ask 50% over the market price all evening, and take none home'),
  tricky(2, 'winback', 'Down the street', 'Win them back', 'Have 10 townspeople come back from the rival by themselves', 10),
  tricky(1, 'freenight', 'Down the street', 'Free evening', 'Bring goods to the night market and sell none'),

  tricky(3, 'holiday', 'Helpers and craft', "Everyone's holiday", 'Make a profit 3 days in a row while every helper rests', 3),
  plain(3, 'jack', 'Helpers and craft', 'Jack of all trades', 'Raise one goblin to level 5 in all four jobs', 4, s => Math.max(0, ...s.world!.helpers.filter(h => h.kind === 'goblin').map(h => JOBS4.filter(j => levelOf(h, j) === 5).length))),
  tricky(3, 'steady', 'Helpers and craft', 'Steady hand', 'Make 10 masterworks in a row by hand', 10),
  tricky(2, 'talked', 'Helpers and craft', 'Talked round', 'Take a goblin from "About to leave" to "Cheerful"'),
  tricky(1, 'soft', 'Helpers and craft', 'Soft touch', 'Say yes to 5 goblin wishes in a row', 5),

  tricky(3, 'fool', 'Cellar, champion and deals', "Fool's errand", 'Win a mission with a chance of 10% or less'),
  tricky(3, 'hands', 'Cellar, champion and deals', 'Bare hands', 'Win a mission without any gear'),
  tricky(3, 'hard', 'Cellar, champion and deals', 'The hard way', 'Finish a story by choosing the greatest risk at every step'),
  tricky(2, 'dining', 'Cellar, champion and deals', 'Fine dining', 'Feed the cellar 4 goods usually worth 200 or more in one day, by hand', 4),
  tricky(2, 'proud', 'Cellar, champion and deals', 'Cursed and proud', 'Earn 1,000 profit in a day that was cursed for at least half of it'),
  plain(1, 'picky', 'Cellar, champion and deals', 'Picky eater', 'Feed the cellar all six kinds of goods', CATEGORIES.length, s => Object.values(s.world!.cellar.record).filter(r => r!.fed > 0).length),
  tricky(1, 'dud', 'Cellar, champion and deals', 'Bought a dud', 'Buy a find without checking it, and get a fake'),
  tricky(1, 'unlucky', 'Cellar, champion and deals', 'Bad luck streak', 'Feed the cellar 5 times in a row and get nothing good', 5),
] as Feat[]).map(worth2)
export const STARS = FEATS.reduce((a, f) => a + f.stars, 0)
const JOBS4 = ['carry', 'counter', 'craft', 'repair'] as const

export interface Standing { feat: Feat; now: number; /** The day it was earned. */ day: number | null; collected: boolean; /** Why the last try ended. */ why?: string }
export function standings(s: GameState): Standing[] {
  const t = tally(s), { feats, stars, trials } = s.world!
  return FEATS.map(feat => ({ feat, now: Math.max(0, Math.min(feat.goal, feat.at(s, t))), day: feats[feat.id] === undefined ? null : dayOf(feats[feat.id]), collected: stars.collected.includes(feat.id), why: trials.why[feat.id] }))
}

const REACHED: Record<string, (s: GameState, t: Tally) => number> = {
  trade: (_, t) => t.count('sale') + t.count('haggle'), money: (_, t) => t.bestDay, shop: s => owned(s),
  street: s => s.world!.night.held, crew: s => s.crafted, cellar: s => s.world!.trials.won,
}
export const goalsFor = (id: string) => CORES.find(c => c.id === id)!.goals.map(g => g || ALL_UPGRADES.length)
export interface CoreStanding { core: (typeof CORES)[number]; goals: number[]; now: number; /** The day each tier was reached. */ days: (number | null)[]; /** The highest tier collected. */ tier: number }
export function coreStandings(s: GameState): CoreStanding[] {
  const t = tally(s), { feats } = s.world!
  return CORES.map(core => ({ core, goals: goalsFor(core.id), now: REACHED[core.id](s, t), tier: tierOf(s.world, core.id), days: [1, 2, 3, 4].map(n => { const at = feats[tierId(core.id, n)]; return at === undefined ? null : dayOf(at) }) }))
}
const TIERS = new Map(CORES.flatMap(c => c.goals.map((_, i) => [tierId(c.id, i + 1), `${c.name}, tier ${i + 1}`] as const)))
export const nameOf = (id: string): string | undefined => TIERS.get(id) ?? FEATS.find(f => f.id === id)?.name
/** Achievements earned, core tiers left out. */
export const earnedIn = (s: GameState) => FEATS.filter(f => s.world!.feats[f.id] !== undefined).length

/** Marks what has been reached since the last look. Once earned, it stays. */
export function award(s: GameState, quiet = false): void {
  const { feats } = s.world!
  const mark = (id: string) => {
    feats[id] = s.tick
    if (!quiet) log(s, 'good', `Achievement: ${nameOf(id)}`)
  }
  for (const { feat, now, day } of standings(s)) if (day === null && now >= feat.goal) mark(feat.id)
  for (const { core, goals, now, days } of coreStandings(s)) goals.forEach((g, i) => { if (days[i] === null && now >= g) mark(tierId(core.id, i + 1)) })
}
export const featsFit = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x) && Object.values(x).every(v => typeof v === 'number' && Number.isFinite(v))

// Collecting and spending

export type StarCommand = { type: 'collect'; id: string } | { type: 'collectAll' } | { type: 'buyPerk'; id: string } | { type: 'dropPerk'; id: string } | { type: 'setShowcase'; item: string | null }
/** Earned, and not collected yet. */
export const waiting = (s: GameState) => Object.keys(s.world!.feats).filter(id => nameOf(id) && !s.world!.stars.collected.includes(id))
export const collectedStars = (x: Stars) => FEATS.reduce((a, f) => a + (x.collected.includes(f.id) ? f.stars : 0), 0)
const spentOn = (id: string, level: number) => PERKS.find(p => p.id === id)!.cost.slice(0, level).reduce((a, b) => a + b, 0)
export const spentStars = (x: Stars) => Object.entries(x.perks).reduce((a, [id, n]) => a + spentOn(id, n), 0)
export const freeStars = (s: GameState) => collectedStars(s.world!.stars) - spentStars(s.world!.stars)
const coreFor = (group: Group) => CORES.find(c => c.group === group)!

/** Why the next level of a perk cannot be bought, or nothing. */
export function perkLocked(s: GameState, id: string): string {
  const p = PERKS.find(x => x.id === id), x = s.world!.stars
  if (!p) return 'Unknown perk.'
  const level = x.perks[id] ?? 0, c = coreFor(p.group)
  if (level >= p.by.length) return 'You have all of it.'
  if (tierOf(s.world, c.id) < p.tiers[level]) return `Opens with tier ${p.tiers[level]} of ${c.name}.`
  return freeStars(s) < p.cost[level] ? `Costs ${p.cost[level]} ${p.cost[level] === 1 ? 'star' : 'stars'}. You have ${freeStars(s)}.` : ''
}
/** Why a perk cannot be taken back now, or nothing. */
export function perkKept(s: GameState, id: string): string {
  const x = s.world!.stars, level = x.perks[id]
  if (!level) return 'You do not have that perk.'
  if (x.since[id] === dayOf(s.tick)) return 'You changed this today. Take it back tomorrow.'
  const room = id === 'corner' ? PERKS.find(p => p.id === id)!.by[level - 1] : 0
  return room > freeSpace(s) ? `Make room first: ${room} spaces must be free.` : ''
}
export function applyStars(s: GameState, c: StarCommand): Result {
  const w = s.world!, x = w.stars, today = dayOf(s.tick)
  switch (c.type) {
    case 'collect':
      if (!waiting(s).includes(c.id)) return fail('There is nothing to collect.')
      x.collected.push(c.id)
      return OK
    case 'collectAll': {
      const all = waiting(s)
      if (!all.length) return fail('There is nothing to collect.')
      x.collected.push(...all)
      return OK
    }
    case 'buyPerk': {
      const why = perkLocked(s, c.id)
      if (why) return fail(why)
      const level = x.perks[c.id] ?? 0, { by } = PERKS.find(p => p.id === c.id)!
      if (c.id === 'corner') s.shop.capacity += by[level] - (by[level - 1] ?? 0)
      x.perks[c.id] = level + 1
      x.since[c.id] = today
      return OK
    }
    case 'dropPerk': {
      const why = perkKept(s, c.id)
      if (why) return fail(why)
      if (c.id === 'corner') s.shop.capacity -= PERKS.find(p => p.id === c.id)!.by[x.perks[c.id] - 1]
      delete x.perks[c.id]
      x.since[c.id] = today
      if (c.id === 'showcase') x.showcase = null
      return OK
    }
    case 'setShowcase':
      if (!x.perks.showcase) return fail('You need the Showcase perk first.')
      if (c.item !== null && !ITEMS.some(i => i.id === c.item)) return fail('Unknown item.')
      if (x.showcase?.day === today) return fail('You chose today already. Choose again tomorrow.')
      x.showcase = c.item === null ? null : { item: c.item, day: today }
      return OK
  }
}

// Saves

/** Forgets achievements that no longer exist. */
export function tidyFeats(s: GameState): void {
  const { feats, stars } = s.world!
  for (const id of Object.keys(feats)) if (!nameOf(id)) delete feats[id]
  stars.collected = stars.collected.filter(id => feats[id] !== undefined)
}
/** No more stars spent than were collected. */
export const starsKnown = (x: Stars) => spentStars(x) <= collectedStars(x)
/** What an older save can still prove. Today was not seen from its start, so it proves nothing. */
export function learnPast(s: GameState): void {
  const t = s.world!.trials, all = s.missionReports.filter(r => r.success)
  // Level L takes 2 + 4 + ... + 2(L - 1) wins.
  t.won = s.champions.reduce((a, c) => a + c.level * (c.level - 1) + c.wins, 0)
  if (all.some(r => r.chance <= 0.1)) t.done.push('fool')
  t.grudges = Object.entries(s.world!.folk).filter(([, r]) => r.regard <= GRUDGE).map(([n]) => n)
  t.today = newToday(dayOf(s.tick), false)
}
