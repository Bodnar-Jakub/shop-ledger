import type { ChainProgress, Champion, ChampionCommand, Mission, MissionReport } from './champion'
import type { Clerk, ClerkCommand } from './clerks'
import type { MarketEvent } from './events'
import type { Haggle, HaggleCommand, HaggleResult } from './haggle'
import type { LogLine } from './log'
import type { Market } from './market'
import type { Opportunity, OpportunityCommand } from './opportunities'
import type { RuleCommand, Rules } from './rules'
import type { StockLine } from './stock'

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
export interface Shop { capacity: number; workshop: boolean; districts: string[]; shops: number; clerkSlots: number }
export interface Stats { visitors: number; sales: number; noStock: number; tooDear: number; leftQueue: number }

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
  log: LogLine[]
  market: Market
  events: MarketEvent[]
  contacts: number
  reputation: number
  shop: Shop
  stock: Record<string, StockLine>
  rules: Rules
  clerks: Clerk[]
  candidates: Clerk[]
  queue: number
  haggles: Haggle[]
  haggleResults: HaggleResult[]
  opportunities: Opportunity[]
  champions: Champion[]
  missions: Mission[]
  missionReports: MissionReport[]
  chain: ChainProgress
  /** Today's counters, and yesterday's for the reports. */
  stats: Stats
  lastStats: Stats
}

export type Command = RuleCommand | ClerkCommand | HaggleCommand | OpportunityCommand | ChampionCommand
export type Result = { ok: true } | { ok: false; error: string }
export const OK: Result = { ok: true }
export const fail = (error: string): Result => ({ ok: false, error })
