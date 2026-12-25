import { core } from './stars'
import { byId, CATEGORIES, ITEMS } from './catalog'
import { eventsDaily } from './events'
import { porterOf, UNLOADS } from './goblins'
import { rand } from './rng'
import { townOn } from './seasons'
import { clamp, DAY } from './state'
import type { GameState } from './types'

export interface Market {
  drift: Record<string, number>
  /** Positive when the player has flooded the market. */
  pressure: Record<string, number>
  history: Record<string, number[]>
}

export const WHOLESALE = 0.62
const SEASON_DAYS = 32

export function initMarket(s: GameState): void {
  s.market = { drift: {}, pressure: {}, history: {} }
  s.events = []
  for (const i of ITEMS) {
    s.market.drift[i.id] = (rand(s) - 0.5) * 0.25
    s.market.history[i.id] = []
  }
  recordHistory(s)
}

const season = (s: GameState, category: string) => {
  const shift = CATEGORIES.indexOf(category as never) / CATEGORIES.length
  return 1 + 0.08 * Math.sin(2 * Math.PI * (s.tick / DAY / SEASON_DAYS + shift))
}

export function marketPrice(s: GameState, id: string): number {
  const item = byId(id)
  let f = Math.exp(s.market.drift[id] - (s.market.pressure[id] ?? 0)) * season(s, item.category)
  for (const e of s.events) if (e.category === item.category && e.endsAt > s.tick) f *= e.multiplier
  f *= townOn(s, 'price', item.category)
  return Math.max(1, Math.round(item.basePrice * clamp(f, 0.4, 2.5)))
}

/** The kind a caravan partner sells cheaper today. Known from the day alone, so it never touches the dice. */
export function dealToday(s: GameState): string | null {
  if (!s.upgrades.includes('partner')) return null
  const day = Math.floor(s.tick / DAY), turn = Math.imul((s.seed + 77) ^ Math.floor(day / CATEGORIES.length), 2654435761) >>> 0
  // Every kind has its turn once in six days, in another order each time.
  const left: string[] = [...CATEGORIES]
  for (let i = 0, h = turn; ; i++) { const [c] = left.splice(h % left.length, 1); if (i === day % CATEGORIES.length) return c; h = Math.imul(h ^ (h >>> 13), 1540483477) >>> 0 }
}
export const DEAL = 0.2
/** What a contract takes off a large order. */
export const BULK = { from: 5, off: 0.12 }
/** What a whole order costs. */
export const orderPrice = (s: GameState, id: string, qty: number) => Math.round(wholesalePrice(s, id) * qty * (qty >= BULK.from && s.upgrades.includes('bulk') ? 1 - BULK.off : 1) * (s.world?.helpers.some(h => h.soul.talents.includes('pack')) ? 0.95 : 1) * (porterOf(s) ? 1 - UNLOADS : 1) * (1 - core(s.world, 'money')))

/** What suppliers charge. Trade contacts lower it, and town news and the season move it either way. */
export const wholesalePrice = (s: GameState, id: string) =>
  Math.max(1, Math.round(marketPrice(s, id) * WHOLESALE * (1 - (s.contacts ?? 0) * 0.02) * townOn(s, 'supply', byId(id).category) * (dealToday(s) === byId(id).category ? 1 - DEAL : 1)))

export const priceHistory = (s: GameState, id: string): number[] => s.market.history[id]

/** Positive quantity when the player sells, negative when the player buys. */
export function recordTrade(s: GameState, id: string, qty: number): void {
  const depth = byId(id).category === 'food' || byId(id).category === 'materials' ? 0.003 : 0.0066
  const weight = qty > 0 ? 1 : 0.6
  s.market.pressure[id] = clamp((s.market.pressure[id] ?? 0) + qty * depth * weight, -0.8, 0.8)
}

function recordHistory(s: GameState): void {
  for (const i of ITEMS) {
    const h = s.market.history[i.id]
    h.push(marketPrice(s, i.id))
    if (h.length > 60) h.shift()
  }
}

export function tickMarket(s: GameState): void {
  if (s.tick % 60 === 0) {
    for (const i of ITEMS) {
      const noise = rand(s) + rand(s) + rand(s) - 1.5
      s.market.drift[i.id] = s.market.drift[i.id] * 0.985 + noise * 0.036
    }
  }
  if (s.tick % DAY === 0) {
    for (const id of Object.keys(s.market.pressure)) s.market.pressure[id] *= 0.75
    // The 3D shop has town news instead, which starts with the new day.
    if (!s.world) eventsDaily(s)
    recordHistory(s)
  }
}
