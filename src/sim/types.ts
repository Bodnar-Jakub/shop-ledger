import type { MarketEvent } from './events'
import type { Market } from './market'

export interface Cause {
  kind: string
  note: string
  item?: string
  clerk?: string
  ref?: string
  qty?: number
  /** What the goods cost to buy or make, for profit reports. */
  cogs?: number
}
export interface LedgerEntry { tick: number; amount: number; cause: Cause }
export interface DailyTotal { day: number; kind: string; item?: string; amount: number; cogs: number; count: number }

export interface GameState {
  version: number
  seed: number
  rng: number
  tick: number
  nextId: number
  gold: number
  startGold: number
  ledger: LedgerEntry[]
  totals: DailyTotal[]
  market: Market
  events: MarketEvent[]
  contacts: number
}

export type Command = { type: 'none' }
export type Result = { ok: true } | { ok: false; error: string }
export const OK: Result = { ok: true }
export const fail = (error: string): Result => ({ ok: false, error })
