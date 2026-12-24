import type { Category } from './catalog'
import { log } from './log'
import { pick, rand, randInt } from './rng'
import { DAY, dayOf } from './state'
import type { GameState } from './types'

/** What a piece of town news does while it lasts. Everything left out stays as usual. */
interface Kind {
  name: string
  /** How the town hears of it the day before, and on the day it starts. */
  rumour: string
  text: string
  /** What a shopkeeper might do about it. */
  tip: string
  mood: 'good' | 'bad' | 'mixed'
  days: [number, number]
  /** The first day it can start. */
  from: number
  goods: Category[]
  /** Market price, what suppliers ask on top of that, and how many more customers look for these goods. */
  price?: number
  supply?: number
  want?: number
  /** For the whole shop: customers, how long orders take, and what customers pay. */
  visits?: number
  delivery?: number
  pay?: number
}

const wanted = (c: Category, price: number, want: number, name: string, rumour: string, text: string, more: Partial<Kind> = {}): Kind =>
  ({ name, rumour, text, tip: `Stock up on ${c} before it starts.`, mood: 'good', days: [2, 4], from: 4, goods: [c], price, want, ...more })
const cheap = (c: Category, price: number, name: string, rumour: string, text: string, more: Partial<Kind> = {}): Kind =>
  ({ name, rumour, text, tip: `Buy ${c} while they are cheap, and sell them once it is over.`, mood: 'mixed', days: [2, 3], from: 6, goods: [c], price, supply: 0.85, ...more })

export const NEWS = {
  bandits: wanted('weapons', 1.5, 2.5, 'Bandits on the north road', 'Two carts came back without their drivers.', 'Nobody leaves town unarmed. Weapons are in demand.'),
  garrison: wanted('armor', 1.45, 2.5, 'The garrison is recruiting', 'A sergeant is asking where to find boots.', 'Every recruit must bring their own armor.'),
  fever: wanted('potions', 1.55, 3, 'Marsh fever', 'There is coughing in the lower streets.', 'Half the town is sick, and all of it wants potions.', { visits: 0.9 }),
  famine: wanted('food', 1.55, 1.8, 'A poor harvest', 'The grain barges ride high in the water.', 'Food is short, and people buy what they can.', { supply: 1.1, tip: 'Order food before it starts. Suppliers will ask more too.' }),
  bridge: wanted('materials', 1.55, 1.6, 'The bridge is out', 'The old bridge groans at every cart.', 'Materials are scarce, and every order takes the long way round.', { supply: 1.15, delivery: 2, mood: 'mixed', tip: 'Order everything you need before it starts. Orders will take twice as long.' }),
  collector: wanted('curios', 1.6, 3, 'A collector is in town', 'Someone rented the whole inn and asked about old masks.', 'Curios are in demand, and nobody asks where they came from.'),
  armory: cheap('weapons', 0.65, 'The militia sells its armory', 'The militia is counting its spears again.', 'Weapons are cheap everywhere.'),
  smiths: cheap('armor', 0.67, 'Too much armor', 'The smiths have hammered day and night.', 'The smiths made more armor than anyone needs.'),
  guild: cheap('potions', 0.65, 'The alchemists open their stores', 'The alchemists are clearing their cellars.', 'Potions are cheap everywhere.'),
  harvest: cheap('food', 0.65, 'A heavy harvest', 'The barns are full to the doors.', 'Food is cheap everywhere.', { tip: 'Buy food that keeps, such as honey, and sell it once this is over.' }),
  convoy: cheap('materials', 0.65, 'A trade convoy', 'Dust on the south road, and a great deal of it.', 'Materials are cheap, and orders arrive twice as fast.', { delivery: 0.5, mood: 'good' }),
  estate: cheap('curios', 0.65, 'A noble estate is auctioned', 'A great house has gone quiet, and its doors stand open.', 'Curios are cheap everywhere.'),
  fair: { name: 'Market fair', rumour: 'Tents are going up by the river.', text: 'The streets are full, and everyone is hungry.', tip: 'Fill every shelf, food first.', mood: 'good', days: [1, 2], from: 5, goods: ['food'], want: 1.5, visits: 1.4 },
  payday: { name: 'Payday at the mines', rumour: 'The mine wagons are due, with the wages.', text: 'The miners have been paid, and it burns in their pockets.', tip: 'Put your dearest goods on the shelves.', mood: 'good', days: [1, 2], from: 5, goods: [], visits: 1.1, pay: 1.06 },
  rain: { name: 'Black rain', rumour: 'The gulls have gone inland.', text: 'The gutters run black. Few people go out, and carts are slow.', tip: 'Order early. A quiet day is good for crafting and restocking.', mood: 'bad', days: [1, 2], from: 8, goods: [], visits: 0.7, delivery: 1.5 },
} satisfies Record<string, Kind> as Record<string, Kind>

/** One piece of news, from the day it is first heard of. `sold` and `earned` count what it touched. */
export interface News { id: string; startsAt: number; endsAt: number; sold: number; earned: number }
export interface Town { now: News[]; past: News[] }
export const newTown = (): Town => ({ now: [], past: [] })
const PAST = 8

export const running = (s: GameState): News[] => s.world?.town.now.filter(n => n.startsAt <= s.tick && s.tick < n.endsAt) ?? []
export const coming = (s: GameState): News[] => s.world?.town.now.filter(n => n.startsAt > s.tick) ?? []
const times = (s: GameState, f: (k: Kind) => number | undefined) => running(s).reduce((a, n) => a * (f(NEWS[n.id]) ?? 1), 1)

/** What the news does to the price, the supplier or the demand for one kind of goods. */
export const newsOn = (s: GameState, what: 'price' | 'supply' | 'want', c: Category): number => times(s, k => (k.goods.includes(c) ? k[what] : 1))
/** What it does to the whole shop. */
export const newsFor = (s: GameState, what: 'visits' | 'delivery' | 'pay'): number => times(s, k => k[what])
/** 1 while these goods fetch more than usual, -1 while they fetch less. */
export const newsMark = (s: GameState, c: Category): number => Math.sign(newsOn(s, 'price', c) - 1)

/** What it changes, in numbers. A lower price is neither good nor bad: it is good for buying only. */
export function newsFacts(id: string): { text: string; tone: '' | 'pos' | 'neg' }[] {
  const k = NEWS[id], out: { text: string; tone: '' | 'pos' | 'neg' }[] = [], is = (good: boolean) => (good ? 'pos' : 'neg')
  const share = (x: number) => `${x > 1 ? '+' : '−'}${Math.round(Math.abs(x - 1) * 100)}%`
  if (k.price) out.push({ text: `Price of ${k.goods[0]} ${share(k.price)}`, tone: k.price > 1 ? 'pos' : '' })
  if (k.want) out.push({ text: `${k.want}x as many want ${k.goods[0]}`, tone: 'pos' })
  if (k.supply) out.push({ text: k.supply > 1 ? `Suppliers add another ${Math.round((k.supply - 1) * 100)}%` : `Suppliers take off another ${Math.round((1 - k.supply) * 100)}%`, tone: is(k.supply < 1) })
  if (k.visits) out.push({ text: `Customers ${share(k.visits)}`, tone: is(k.visits > 1) })
  if (k.pay) out.push({ text: `Customers pay ${share(k.pay)}`, tone: is(k.pay > 1) })
  if (k.delivery) out.push({ text: k.delivery > 1 ? `Orders take ${k.delivery}x as long` : 'Orders arrive in half the time', tone: is(k.delivery < 1) })
  return out
}

/** Counts a sale toward the news that touched it. */
export function countSale(s: GameState, c: Category, qty: number, total: number): void {
  for (const n of running(s)) { const { goods } = NEWS[n.id]; if (!goods.length || goods.includes(c)) { n.sold += qty; n.earned += total } }
}

/**
 * At the start of each day old news ends, what was announced begins, and perhaps something new is heard, always a day ahead.
 * It has its own dice, made from the seed and the day, so nothing you do changes what happens in town.
 */
export function newsDaily(s: GameState, sells: (c: Category) => boolean): void {
  const t = s.world!.town, day = dayOf(s.tick)
  for (const n of t.now.filter(x => x.endsAt <= s.tick)) {
    t.past.push(n)
    log(s, 'info', `${NEWS[n.id].name}: it is over. You sold ${n.sold} ${n.sold === 1 ? 'thing' : 'things'}`, n.earned || undefined)
  }
  t.past.splice(0, t.past.length - PAST)
  t.now = t.now.filter(n => n.endsAt > s.tick)
  for (const n of t.now) if (n.startsAt === s.tick) log(s, NEWS[n.id].mood === 'mixed' ? 'info' : (NEWS[n.id].mood as 'good' | 'bad'), `${NEWS[n.id].name}. ${NEWS[n.id].text}`)
  const dice = { rng: (s.seed * 15731 + day * 789221) | 0 }
  // Quiet spells are part of it, but never long ones.
  if (t.now.length >= 2 || rand(dice) > (t.now.length ? 0.25 : 0.6)) return
  const recent = new Set([...t.now, ...t.past.slice(-3)].map(n => n.id)), busy = new Set(t.now.flatMap(n => NEWS[n.id].goods))
  const open = Object.keys(NEWS).filter(id => { const k = NEWS[id]; return k.from <= day + 1 && !recent.has(id) && !k.goods.some(c => busy.has(c) || !sells(c)) })
  if (!open.length) return
  const id = pick(dice, open), startsAt = s.tick + DAY
  t.now.push({ id, startsAt, endsAt: startsAt + randInt(dice, ...NEWS[id].days) * DAY, sold: 0, earned: 0 })
  log(s, 'info', `Heard in the street: ${NEWS[id].rumour} Tomorrow: ${NEWS[id].name}`)
}

/** What the crier has to say this morning: what ended, what began and what is coming. */
export function morning(s: GameState): { over: News[]; begun: News[]; soon: News[] } {
  const { now, past } = s.world!.town, dawn = (dayOf(s.tick) - 1) * DAY
  return { over: past.filter(n => n.endsAt === dawn), begun: now.filter(n => n.startsAt === dawn), soon: now.filter(n => n.startsAt === dawn + DAY) }
}
/** Older saves kept plain market events. The same news goes on, under its new name. */
export function adopt(s: GameState): void {
  for (const e of s.events) {
    const id = Object.keys(NEWS).find(k => NEWS[k].price && NEWS[k].goods[0] === e.category && NEWS[k].price! > 1 === e.multiplier > 1)
    if (id && e.endsAt > s.tick) s.world!.town.now.push({ id, startsAt: s.tick, endsAt: Math.ceil(e.endsAt / DAY) * DAY, sold: 0, earned: 0 })
  }
  s.events = []
}

const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
const newsFits = (n: any) => typeof n === 'object' && n !== null && Object.hasOwn(NEWS, String(n.id)) && [n.startsAt, n.endsAt, n.sold, n.earned].every(num)
export const townFits = (t: any): boolean => typeof t === 'object' && t !== null && [t.now, t.past].every(x => Array.isArray(x) && x.every(newsFits))
