import type { Category } from './catalog'
import { log } from './log'
import { newsFor, newsOn } from './news'
import { dayOf } from './state'
import type { GameState } from './types'

/** Four seasons of ten days, one after the other. They follow from the day alone, so a save needs to keep nothing. */
export const SEASON_DAYS = 10
export const SEASON_IDS = ['spring', 'summer', 'autumn', 'winter'] as const
export type SeasonId = (typeof SEASON_IDS)[number]
/** The season on a day. Day 1 is the first day of spring. */
export const seasonOn = (day: number): SeasonId => SEASON_IDS[Math.floor((Math.max(1, day) - 1) / SEASON_DAYS) % 4]
export const seasonOf = (s: GameState): SeasonId => seasonOn(dayOf(s.tick))

type Goods = Partial<Record<Category, number>>
/** What a season does all through its days. Everything left out stays as usual. */
export interface Season {
  name: string
  text: string
  /** What to do before it starts, and while it lasts. */
  ready: string
  tip: string
  /** Market price, what suppliers ask on top of that, and how many more customers look for these goods. */
  price?: Goods
  supply?: Goods
  want?: Goods
  visits?: number
  delivery?: number
  pay?: number
  /** How long food keeps, as a share of the usual time. */
  keeps?: number
}
/** Milder than town news, because everyone can see them coming. */
export const SEASONS: Record<SeasonId, Season> = {
  spring: {
    name: 'Spring', text: 'Colds go round, and traders bring wood and ore to town again.',
    ready: 'Order potions now, before their price goes up.', tip: 'Keep potions on the shelves, and stock up on materials.',
    price: { potions: 1.1 }, want: { potions: 1.3 }, supply: { materials: 0.92 },
  },
  summer: {
    name: 'Summer', text: 'The roads are dry and full of travelers.',
    ready: 'Order weapons now, and sell old food before it spoils.', tip: 'Keep weapons and food on the shelves, but order food in small amounts.',
    want: { weapons: 1.15, food: 1.25 }, visits: 1.06, keeps: 0.7,
  },
  autumn: {
    name: 'Autumn', text: 'The harvest is in, and people get ready for the cold.',
    ready: 'Order armor and materials now, before their price goes up.', tip: 'Sell armor and materials. Near the end, buy food that keeps, for winter.',
    price: { armor: 1.04, materials: 1.04 }, want: { armor: 1.15, materials: 1.25 }, supply: { food: 0.88 },
  },
  winter: {
    name: 'Winter', text: 'Snow slows the carts, and many people stay at home.',
    ready: 'Fill your storage now, with potions and food first. Orders will be slow.', tip: 'Order early, and keep potions and food on the shelves.',
    want: { potions: 1.2, food: 1.2 }, visits: 0.82, delivery: 1.4, pay: 1.05,
  },
}
const now = (s: GameState): Season | null => (s.world ? SEASONS[seasonOf(s)] : null)

/** What the season does to the price, the supplier or the demand for one kind of goods. */
export const seasonal = (s: GameState, what: 'price' | 'supply' | 'want', c: Category): number => now(s)?.[what]?.[c] ?? 1
/** The season and the news together, for one kind of goods and for the whole shop. */
export const townOn = (s: GameState, what: 'price' | 'supply' | 'want', c: Category): number => newsOn(s, what, c) * seasonal(s, what, c)
export const townFor = (s: GameState, what: 'visits' | 'delivery' | 'pay'): number => newsFor(s, what) * (now(s)?.[what] ?? 1)
/** How long food keeps now, as a share of the usual time. */
export const keeping = (s: GameState): number => now(s)?.keeps ?? 1

/** Days before a season that the town is told of it. */
export const WARNING = 2
export interface Calendar { id: SeasonId; next: SeasonId; /** Days until the next one starts. 1 on the last day. */ left: number; /** Whether it began this morning. */ fresh: boolean }
export function calendar(s: GameState): Calendar {
  const day = dayOf(s.tick), left = SEASON_DAYS - ((day - 1) % SEASON_DAYS)
  return { id: seasonOn(day), next: seasonOn(day + left), left, fresh: left === SEASON_DAYS && day > 1 }
}
/** What the crier says about it this morning, if anything. */
export function seasonNews(s: GameState): 'begun' | 'soon' | null {
  const { left, fresh } = calendar(s)
  return fresh ? 'begun' : left === WARNING ? 'soon' : null
}

/** What it changes, in numbers. Dearer goods bring in more, and cheaper suppliers cost less. */
export function seasonFacts(id: SeasonId): { text: string; tone: 'pos' | 'neg' }[] {
  const x = SEASONS[id], out: { text: string; tone: 'pos' | 'neg' }[] = [], add = (good: boolean, text: string) => out.push({ text, tone: good ? 'pos' : 'neg' })
  const share = (n: number) => `${n > 1 ? '+' : '−'}${Math.round(Math.abs(n - 1) * 100)}%`
  if (x.visits) add(x.visits > 1, `Customers ${share(x.visits)}`)
  if (x.pay) add(x.pay > 1, `Customers pay ${share(x.pay)}`)
  for (const [c, n] of Object.entries(x.price ?? {})) add(n > 1, `Price of ${c} ${share(n)}`)
  for (const [c, n] of Object.entries(x.want ?? {})) add(n > 1, `${n}x as many want ${c}`)
  for (const [c, n] of Object.entries(x.supply ?? {})) add(n < 1, `Suppliers ${n < 1 ? 'take' : 'add'} ${Math.round(Math.abs(n - 1) * 100)}% ${n < 1 ? 'off' : 'to'} ${c}`)
  if (x.delivery) add(x.delivery < 1, `Orders take ${x.delivery}x as long`)
  if (x.keeps) add(x.keeps > 1, `Food spoils ${Math.round((1 - x.keeps) * 100)}% sooner`)
  return out
}

/** At the start of a day: the warning, or the first day of a season. */
export function seasonDaily(s: GameState): void {
  const news = seasonNews(s), { id, next } = calendar(s)
  if (news === 'begun') log(s, 'info', `${SEASONS[id].name} is here. ${SEASONS[id].text}`)
  if (news === 'soon') log(s, 'info', `${SEASONS[next].name} starts in ${WARNING} days. ${SEASONS[next].ready}`)
}
