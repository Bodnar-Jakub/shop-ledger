import { CATEGORIES, ITEMS } from './catalog'
import { log } from './log'
import { CHAINS } from './missions'
import { NIGHT } from './night'
import { netByDay } from './reports'
import { rivalOpen } from './rival'
import { ALL_UPGRADES } from './shop'
import { dayOf } from './state'
import type { GameState } from './types'

/** Things that are counted in one pass over the whole ledger. */
interface Tally { count(kind: string): number; kinds: number; bestDay: number }
export interface Feat { id: string; group: string; name: string; text: string; readonly goal: number; at(s: GameState, t: Tally): number }

const TRADES = ['sale', 'haggle', 'order', 'swing', 'night']
function tally(s: GameState): Tally {
  const n = new Map<string, number>(), sold = new Set<string>()
  const add = (kind: string, item: string | undefined, count: number) => { n.set(kind, (n.get(kind) ?? 0) + count); if (item && TRADES.includes(kind)) sold.add(item) }
  for (const t of s.totals) add(t.kind, t.item, t.count)
  for (const e of s.ledger) add(e.cause.kind, e.cause.item, 1)
  return { count: k => n.get(k) ?? 0, kinds: sold.size, bestDay: netByDay(s).reduce((a, d) => Math.max(a, d.net), 0) }
}
/** The same goal at several sizes. */
const steps = (id: string, group: string, at: Feat['at'], list: [goal: number, name: string, text: string][]): Feat[] => list.map(([goal, name, text], i) => ({ id: `${id}${i + 1}`, group, name, text, goal, at }))
const one = (id: string, group: string, name: string, text: string, done: (s: GameState, t: Tally) => boolean): Feat => ({ id, group, name, text, goal: 1, at: (s, t) => (done(s, t) ? 1 : 0) })

const fed = (s: GameState) => Object.values(s.world!.cellar.record).reduce((a, r) => a + r!.fed, 0)
const seen = (s: GameState, k: 'jackpot' | 'curse') => Object.values(s.world!.cellar.record).reduce((a, r) => a + (r!.seen[k] ?? 0), 0)
const mine = (s: GameState) => s.haggleResults.filter(r => r.byPlayer && r.price > 0 && r.side === 'sell')

export const FEATS: Feat[] = [
  ...steps('sales', 'Trade', (_, t) => t.count('sale') + t.count('haggle'), [[1, 'First coin', 'Sell something'], [100, 'A steady trade', 'Make 100 sales'], [1000, 'Busy counter', 'Make 1,000 sales'], [3000, 'Known by everyone', 'Make 3,000 sales']]),
  ...steps('kinds', 'Trade', (_, t) => t.kinds, [[15, 'A bit of everything', 'Sell 15 different goods'], [ITEMS.length, 'One of each', `Sell all ${ITEMS.length} kinds of goods`]]),
  one('smooth', 'Trade', 'Not one complaint', 'Finish a day with 15 sales where nobody found a price too high or gave up waiting', s => s.lastStats.sales >= 15 && !s.lastStats.tooDear && !s.lastStats.leftQueue),
  ...steps('haggle', 'Trade', (_, t) => t.count('haggle'), [[10, 'Quick tongue', 'Close 10 haggles'], [250, 'Silver tongue', 'Close 250 haggles']]),
  one('limit', 'Trade', 'To the last coin', "Close a haggle yourself at exactly the customer's limit", s => mine(s).some(r => r.price === r.best)),

  ...steps('gold', 'Money', s => s.gold, [[1000, 'A full purse', 'Hold 1,000 gold'], [10_000, 'A full chest', 'Hold 10,000 gold'], [50_000, 'A full cellar', 'Hold 50,000 gold']]),
  ...steps('day', 'Money', (_, t) => t.bestDay, [[100, 'A good day', 'Earn 100 profit in one day'], [500, 'A great day', 'Earn 500 profit in one day'], [2000, 'A day to remember', 'Earn 2,000 profit in one day']]),
  ...steps('debt', 'Money', s => s.campaign.milestone, [[1, 'A weight lifted', 'Reach the first debt milestone'], [3, 'Over the hill', 'Reach the third debt milestone'], [5, 'Free and clear', 'Pay off the whole debt']]),

  ...steps('build', 'Shop', s => s.upgrades.length, [[5, 'Settling in', 'Buy 5 upgrades'], [20, 'A proper shop', 'Buy 20 upgrades']]),
  { id: 'build3', group: 'Shop', name: 'Nothing left to buy', text: 'Buy every upgrade', get goal() { return ALL_UPGRADES.length }, at: s => s.upgrades.length },
  ...steps('fame', 'Shop', s => Math.round(s.reputation), [[75, 'Well liked', 'Reach 75 reputation'], [100, 'Beloved', 'Reach 100 reputation']]),
  ...steps('age', 'Shop', s => dayOf(s.tick), [[10, 'Still open', 'Reach day 10'], [50, 'Part of the street', 'Reach day 50'], [100, 'An old name', 'Reach day 100']]),

  one('scouted', 'Down the street', 'Just looking', "Read the rival shop's prices", s => !!s.world!.rival.seen || s.world!.rival.bought !== null),
  ...steps('haul', 'Down the street', s => s.world!.rival.haul, [[1, 'A good eye', 'Buy a bargain at the market'], [100, 'First at the stalls', 'Buy 100 things at the market']]),
  one('faithful', 'Down the street', 'They like it here', 'Twenty days after the rival opens, lose no more than 4 townspeople to it', s => rivalOpen(s) && dayOf(s.tick) >= s.world!.rival.opens + 20 && s.world!.rival.won.length <= 4),
  one('buyout', 'Down the street', 'Both ends of the street', 'Buy out the rival shop', s => s.world!.rival.bought !== null),

  ...steps('nights', 'Down the street', s => s.world!.night.held, [[1, 'Under the lanterns', 'Keep a stall at a night market'], [8, 'A face they know', 'Keep a stall at 8 night markets']]),
  one('nightout', 'Down the street', 'Nothing to carry home', 'Sell 20 goods in one night market', s => s.world!.night.past.some(n => n.sold.reduce((a, r) => a + r.qty, 0) >= NIGHT.room)),
  one('nightrush', 'Down the street', 'Next, please', 'Make 15 sales in a row yourself at a night market', s => s.world!.night.past.some(n => n.top >= 15)),

  ...steps('help', 'Helpers and craft', s => s.world!.helpers.length, [[1, 'Extra hands', 'Have a helper'], [5, 'A small crew', 'Have 5 helpers at once'], [10, 'A full house', 'Have 10 helpers at once']]),
  one('golem', 'Helpers and craft', 'It moves', 'Build a golem', s => s.world!.helpers.some(h => h.kind === 'golem')),
  ...steps('craft', 'Helpers and craft', s => s.crafted, [[1, 'Made here', 'Craft something'], [50, 'Workshop hours', 'Craft 50 goods'], [250, 'Master maker', 'Craft 250 goods']]),

  ...steps('feed', 'Cellar, champion and deals', fed, [[1, 'Here, eat this', 'Feed what lives in the cellar'], [50, 'An old friend', 'Feed it 50 times']]),
  one('hoard', 'Cellar, champion and deals', 'The hoard', 'Get the rarest gift from the cellar', s => seen(s, 'jackpot') > 0),
  one('cursed', 'Cellar, champion and deals', 'It bites', 'Be cursed by the cellar', s => seen(s, 'curse') > 0),
  { id: 'odds', group: 'Cellar, champion and deals', name: 'I know its mind', text: 'Learn the true odds for all six kinds of goods', goal: CATEGORIES.length, at: s => Object.values(s.world!.cellar.record).filter(r => r!.fed >= 12).length },
  ...steps('win', 'Cellar, champion and deals', s => s.champions.reduce((a, c) => a + c.wins, 0), [[1, 'Safe return', 'Win a mission'], [25, 'Names in songs', 'Win 25 missions']]),
  one('bold', 'Cellar, champion and deals', 'Against the odds', 'Win a mission with a chance under 40%', s => s.missionReports.some(r => r.success && r.chance < 0.4)),
  { id: 'story', group: 'Cellar, champion and deals', name: 'The whole tale', text: 'Finish every story', goal: CHAINS.length, at: s => s.chain.finished.length },
  ...steps('order', 'Cellar, champion and deals', (_, t) => t.count('order'), [[1, 'Made to order', 'Fill a special order'], [25, 'Always delivers', 'Fill 25 special orders']]),
]

export interface Standing { feat: Feat; now: number; /** The day it was earned. */ day: number | null }
export function standings(s: GameState): Standing[] {
  const t = tally(s), got = s.world!.feats
  return FEATS.map(feat => ({ feat, now: Math.max(0, Math.min(feat.goal, feat.at(s, t))), day: got[feat.id] === undefined ? null : dayOf(got[feat.id]) }))
}
/** Marks what has been reached since the last look. Once earned, it stays. */
export function award(s: GameState, quiet = false): void {
  for (const { feat, now, day } of standings(s)) if (day === null && now >= feat.goal) {
    s.world!.feats[feat.id] = s.tick
    if (!quiet) log(s, 'good', `Achievement: ${feat.name}`)
  }
}
export const featsFit = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x) && Object.values(x).every(v => typeof v === 'number' && Number.isFinite(v))
