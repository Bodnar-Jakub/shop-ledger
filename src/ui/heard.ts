import { dayOf } from '../sim/state'
import type { GameState } from '../sim/types'

export const SOUNDS = ['coins', 'crate', 'lift', 'place', 'grumble', 'build', 'milestone', 'night', 'breakage', 'return', 'notice', 'stopped', 'scratch', 'nothing', 'spit', 'gift', 'bless', 'curse', 'hoard', 'strike', 'stir', 'miss', 'ledger', 'page', 'wood', 'stone', 'dirt', 'lute', 'hooves', 'bark', 'cluck', 'owl'] as const
/** The street's own sounds, which can be turned off apart. */
export const OUTDOORS = new Set<string>(['lute', 'hooves', 'bark', 'cluck', 'owl'])
export type SoundName = (typeof SOUNDS)[number]

/** What can be heard, taken from the state, so the rules need not know about sound. */
export interface Ears { day: number; sales: number; left: number; arrivals: number; /** Units in crates. More may join a crate that stands there. */ yard: number; held: number; upgrades: number; milestone: number; reports: number; deals: string; stopped: number; broken: number; crafted: number }
export function listen(s: GameState): Ears {
  const w = s.world!, newest = s.world!.crates.reduce((a, c) => Math.max(a, Number(c.id.slice(1)) || 0), 0)
  let broken = 0
  // Only today's entries are looked at, newest first.
  for (let i = s.ledger.length - 1; i >= 0 && dayOf(s.ledger[i].tick) === dayOf(s.tick); i--) if (s.ledger[i].cause.kind === 'broken' && !s.ledger[i].cause.note?.includes(' ate ')) broken++
  const { stall, past } = w.night, last = past.at(-1), tonight = stall ?? (last?.day === dayOf(s.tick) ? last : null)
  return {
    day: dayOf(s.tick), sales: s.stats.sales + (tonight ? tonight.mine + tonight.theirs : 0), left: s.stats.leftQueue + (tonight?.missed.tired ?? 0), arrivals: newest, yard: w.crates.reduce((a, c) => a + c.qty, 0), held: w.hands?.qty ?? 0, upgrades: s.upgrades.length, milestone: s.campaign.milestone,
    reports: s.missionReports.at(-1)?.tick ?? 0, deals: s.opportunities.at(-1)?.id ?? '', stopped: w.helpers.filter(h => h.stopped).length, broken, crafted: s.crafted,
  }
}
export function heard(a: Ears, b: Ears): SoundName[] {
  const out: SoundName[] = []
  // The day's counters start again each morning.
  const up = (k: 'sales' | 'left' | 'broken') => b[k] > (a.day === b.day ? a[k] : 0)
  if (b.day > a.day) out.push('night')
  if (up('sales')) out.push('coins')
  if (up('left')) out.push('grumble')
  if (up('broken')) out.push('breakage')
  if ((b.arrivals > a.arrivals || (b.yard > a.yard && b.crafted === a.crafted)) && b.held >= a.held) out.push('crate')
  if (b.held > a.held) out.push('lift')
  if (b.held < a.held) out.push('place')
  if (b.milestone > a.milestone) out.push('milestone')
  else if (b.upgrades > a.upgrades) out.push('build')
  if (b.reports > a.reports) out.push('return')
  if (b.deals !== a.deals && Number(b.deals.slice(1)) > (Number(a.deals.slice(1)) || 0)) out.push('notice')
  if (b.stopped > a.stopped) out.push('stopped')
  return out
}
