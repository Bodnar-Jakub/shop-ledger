import type { Campaign, CampaignCommand } from './campaign'
import type { ChainProgress, Champion, ChampionCommand, Mission, MissionReport } from './champion'
import type { ClassId } from './classes'
import type { Clerk, ClerkCommand } from './clerks'
import type { LoanCommand } from './costs'
import type { MarketEvent } from './events'
import type { Haggle, HaggleCommand, HaggleResult } from './haggle'
import type { LogLine } from './log'
import type { Market } from './market'
import type { Opportunity, OpportunityCommand } from './opportunities'
import type { RuleCommand, Rules } from './rules'
import type { StockLine } from './stock'
import type { World } from './world'
import type { CraftCommand, CraftJob } from './workshop'

export interface Cause {
  kind: string
  note: string
  item?: string
  clerk?: string
  ref?: string
  /** The class of the customer who bought it. */
  buyer?: ClassId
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
  dealPool: number
  sideDeals: number
  champions: Champion[]
  missions: Mission[]
  missionReports: MissionReport[]
  chain: ChainProgress
  crafting: CraftJob[]
  crafted: number
  loan: number
  upgrades: string[]
  campaign: Campaign
  /** Today's counters, and yesterday's for the reports. */
  stats: Stats
  lastStats: Stats
  /** Only in the 3D shop: where goods and people are. */
  world?: World
}

export type Command = RuleCommand | ClerkCommand | HaggleCommand | OpportunityCommand | ChampionCommand | LoanCommand | CraftCommand | CampaignCommand
export type Result = { ok: true } | { ok: false; error: string }
export const OK: Result = { ok: true }
export const fail = (error: string): Result => ({ ok: false, error })
