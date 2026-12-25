import { byId } from './catalog'
import { DAY, dayOf } from './state'
import type { GameState, LedgerEntry } from './types'

/** Selling goods, or losing them. Their cost counts when they leave, not when bought. */
const TRADE = new Set(['sale', 'haggle', 'order', 'swing', 'night', 'missionSale', 'spoilage', 'broken', 'gearLost', 'potionUsed', 'fed', 'relic'])
export const SOLD = new Set(['sale', 'haggle', 'order', 'swing', 'night'])
/** Gold turned into stock, or spent on growing and financing the shop. */
const NOT_PROFIT = new Set(['restock', 'lot', 'swingBuy', 'find', 'haggleBuy', 'upgrade', 'debt', 'loan'])

export interface ProfitRow { key: string; revenue: number; cost: number; profit: number; entries: LedgerEntry[] }
const worth = (e: LedgerEntry) => e.amount - (e.cause.cogs ?? 0)

function trades(s: GameState, days: number): LedgerEntry[] {
  const from = dayOf(s.tick) - days
  return s.ledger.filter(e => TRADE.has(e.cause.kind) && dayOf(e.tick) > from)
}
export const tradingProfit = (s: GameState, days: number) => trades(s, days).reduce((a, e) => a + worth(e), 0)

export const hourOf = (tick: number) => 8 + Math.floor((tick % DAY) / 60)

export function profitBy(s: GameState, key: 'item' | 'category' | 'buyer' | 'clerk' | 'hour', days: number): ProfitRow[] {
  const rows = new Map<string, ProfitRow>()
  for (const e of trades(s, days)) {
    const c = e.cause
    const k = key === 'item' ? c.item! : key === 'category' ? byId(c.item!).category : key === 'buyer' ? (c.buyer ?? '') : key === 'clerk' ? (c.clerk ?? (SOLD.has(c.kind) || !s.world ? '' : 'other')) : String(hourOf(e.tick))
    let r = rows.get(k)
    if (!r) rows.set(k, (r = { key: k, revenue: 0, cost: 0, profit: 0, entries: [] }))
    r.revenue += e.amount
    r.cost += c.cogs ?? 0
    r.entries.push(e)
  }
  for (const r of rows.values()) r.profit = r.revenue - r.cost
  return [...rows.values()].sort((a, b) => b.profit - a.profit)
}

/** Profit after wages, rent and other running costs, for every day so far. */
export function netByDay(s: GameState): { day: number; net: number }[] {
  const out = Array.from({ length: dayOf(s.tick) }, (_, i) => ({ day: i + 1, net: 0 }))
  for (const t of s.totals) if (!NOT_PROFIT.has(t.kind)) out[t.day - 1].net += t.amount - t.cogs
  for (const e of s.ledger) if (!NOT_PROFIT.has(e.cause.kind)) out[dayOf(e.tick) - 1].net += worth(e)
  return out
}
