import { byId, type Category, ITEMS } from './catalog'
import type { ClassId } from './classes'
import { holdRate, serviceTime } from './clerks'
import { post } from './ledger'
import { log } from './log'
import { marketPrice, recordTrade } from './market'
import { countSale } from './news'
import { type Sale, relicSale } from './relics'
import { rand, randInt } from './rng'
import { floorPrice, listPrice } from './rules'
import { townOn } from './seasons'
import { clamp, DAY } from './state'
import { perk } from './stars'
import { available, takeStock } from './stock'
import { reach } from './trials'
import { TUNE } from './tuning'
import type { GameState } from './types'

const WANTS: [Category, number][] = [['food', 0.27], ['materials', 0.16], ['potions', 0.2], ['weapons', 0.14], ['armor', 0.13], ['curios', 0.1]]
const QUEUE = 4

/** What kind of goods someone comes in for. `habits` replaces the usual shares for one person. */
/** How many more want what the town crier shouts about. */
export const CRY = 1.8
export const cryShare = (s: GameState) => CRY + perk(s.world, 'loud')
export function wantedCategory(s: GameState, habits?: Record<Category, number>): Category {
  const wants = WANTS.map(([c, w]): [Category, number] => [c, (habits?.[c] ?? w) * townOn(s, 'want', c) * (s.world?.cry === c ? cryShare(s) : 1)])
  let r = rand(s) * (s.world ? wants.reduce((a, [, w]) => a + w, 0) : 1)
  for (const [c, w] of wants) if ((r -= w) < 0) return c
  return 'food'
}

/** The most a customer will pay, as a share of market price. Centred on 1.12. */
export function willingness(s: GameState): number {
  const u = clamp(rand(s), 0.001, 0.999)
  return 1.12 + 0.1 * Math.log(u / (1 - u))
}

export const customersPerDay = (s: GameState) =>
  28 * (0.6 + s.reputation / 125) * (1 + 0.2 * s.shop.districts.length) * (1 + 0.7 * (s.shop.shops - 1))

function choose(s: GameState): string | null {
  const category = wantedCategory(s)
  const options = ITEMS.filter(i => i.category === category && available(s, i.id) > 0)
  if (!options.length) return null
  const weights = options.map(i => i.basePrice ** -TUNE.thrift)
  let r = rand(s) * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < options.length; i++) if ((r -= weights[i]) < 0) return options[i].id
  return options[options.length - 1].id
}

export function sell(s: GameState, id: string, qty: number, total: number, cause: { kind: string; note: string; clerk?: string; ref?: string; buyer?: ClassId }, exact = false): void {
  if (!cause.clerk && total / qty <= marketPrice(s, id) / 2) reach(s, 'generous')
  const cogs = takeStock(s, id, qty)
  post(s, total, { ...cause, item: id, qty, cogs })
  recordTrade(s, id, qty)
  if (!s.world) return
  countSale(s, byId(id).category, qty, total)
  const sale: Sale = { item: id, qty, total, mine: !cause.clerk, kind: cause.kind, exact }
  relicSale(s, sale)
}

function serve(s: GameState): void {
  const k = s.clerks.find(c => c.busyUntil <= s.tick)
  if (!k) return
  s.queue--
  s.stats.visitors++
  k.busyUntil = s.tick + serviceTime(k)
  const id = choose(s)
  if (!id) { s.stats.noStock++; return }
  const item = byId(id)
  const unit = Math.max(floorPrice(s, id), Math.round(listPrice(s, id) * holdRate(k.skill)), 1)
  if (unit > marketPrice(s, id) * willingness(s)) { s.stats.tooDear++; return }
  const qty = Math.min(available(s, id), item.basePrice < 32 ? randInt(s, 1, 4) : 1)
  sell(s, id, qty, unit * qty, { kind: 'sale', clerk: k.id, note: `${k.name} sold ${item.name}` })
  k.skill = Math.min(1, k.skill + 0.0002)
  s.stats.sales++
  log(s, 'sale', `${k.name} sold ${item.name}${qty > 1 ? ` x${qty}` : ''}`, unit * qty)
}

export function tickCustomers(s: GameState): void {
  if (rand(s) < customersPerDay(s) / DAY) {
    if (s.queue < QUEUE + s.clerks.length) s.queue++
    else s.stats.leftQueue++
  }
  if (s.queue > 0) serve(s)
}
