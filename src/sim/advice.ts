import { nextPayment } from './campaign'
import { ALL_UPGRADES } from './shop'
import type { GameState } from './types'

/** A sensible order to grow in. Players are free to ignore it. */
const ORDER = [
  'basket', 'shelf2', 'supplier1', 'nook', 'sign1', 'board', 'training', 'champion', 'orderbook', 'debt', 'rack', 'shelf3', 'beds', 'scout', 'workshop', 'chute', 'supplier2', 'lamps', 'boots', 'sign2', 'debt', 'tools', 'runner', 'golems', 'loft', 'vault', 'shelf4',
  'standing', 'crier', 'cases', 'abacus', 'debt', 'shoes', 'plating', 'champion2', 'overseer', 'plinth2', 'coach', 'bunks', 'debt', 'champion3', 'plinth3', 'hall', 'debt', 'charter',
]
/** The next thing worth saving for, or nothing once everything is done. */
export function advice(s: GameState): { id: string; name: string; cost: number } | null {
  let debts = 0
  for (const id of ORDER) {
    if (id === 'debt') { if (++debts > s.campaign.milestone && s.campaign.debtLeft) return { id, name: 'the next debt payment', cost: nextPayment(s) }; continue }
    const u = ALL_UPGRADES.find(x => x.id === id)!
    // Nobody is left to spy on.
    if (id === 'scout' && s.world!.rival.bought !== null) continue
    if (!s.upgrades.includes(id) && (u.milestone ?? 0) <= s.campaign.milestone && (!u.after || s.upgrades.includes(u.after))) return { id, name: u.name, cost: u.cost }
  }
  return null
}
