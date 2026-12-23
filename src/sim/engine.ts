import { applyChampion, initChampions, tickChampions } from './champion'
import { applyClerk, initClerks, refreshCandidates } from './clerks'
import { tickCustomers } from './customers'
import { applyHaggle, tickHaggles } from './haggle'
import { rollUp } from './ledger'
import { initMarket, tickMarket } from './market'
import { applyOpportunity, refresh, tickOpportunities } from './opportunities'
import { applyRule, initRules, restock } from './rules'
import { DAY, dayOf } from './state'
import { spoilDaily } from './stock'
import { type Command, fail, type GameState, type Result, type Stats } from './types'

const noStats = (): Stats => ({ visitors: 0, sales: 0, noStock: 0, tooDear: 0, leftQueue: 0 })

export function newGame(seed: number): GameState {
  const s = {
    version: 1, seed, rng: seed | 0, tick: 0, nextId: 1, gold: 600, startGold: 600, ledger: [], totals: [], log: [],
    contacts: 0, reputation: 50, queue: 0, haggles: [], haggleResults: [], opportunities: [], stats: noStats(), lastStats: noStats(),
    shop: { capacity: 140, workshop: false, districts: [], shops: 1, clerkSlots: 2 },
  } as unknown as GameState
  initMarket(s)
  initRules(s)
  initClerks(s)
  initChampions(s)
  refresh(s)
  return s
}

function newDay(s: GameState): void {
  s.lastStats = s.stats
  s.stats = noStats()
  spoilDaily(s)
  if (dayOf(s.tick) % 3 === 0) refreshCandidates(s)
  rollUp(s)
}

export function tick(s: GameState): void {
  s.tick++
  tickMarket(s)
  if (s.tick % DAY === 0) newDay(s)
  if (s.tick % 60 === 0) restock(s, 0)
  tickHaggles(s)
  tickCustomers(s)
  tickChampions(s)
  tickOpportunities(s)
}

export function run(s: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) tick(s)
}

export function apply(s: GameState, c: Command): Result {
  switch (c.type) {
    case 'setRestock': case 'setMarkup': case 'setPrice': case 'setMinMargin': case 'buyStock': return applyRule(s, c)
    case 'hireClerk': case 'fireClerk': return applyClerk(s, c)
    case 'haggleCounter': case 'haggleQuality': case 'haggleBundle': case 'haggleRefuse': {
      const r = applyHaggle(s, c)
      refresh(s)
      return r
    }
    case 'bidLot': case 'fillOrder': case 'takeSwing': case 'appraise': case 'buyFind': return applyOpportunity(s, c)
    case 'equip': case 'unequip': case 'sendMission': case 'chooseMission': {
      const r = applyChampion(s, c)
      refresh(s)
      return r
    }
    default: return fail('Unknown command.')
  }
}
