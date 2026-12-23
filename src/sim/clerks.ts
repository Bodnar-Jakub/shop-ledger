import { nextId } from './state'
import { between, pick, rand } from './rng'
import { log } from './log'
import { fail, type GameState, OK, type Result } from './types'

export interface Clerk { id: string; name: string; skill: number; wage: number; busyUntil: number }
export type ClerkCommand = { type: 'hireClerk'; candidateId: string } | { type: 'fireClerk'; clerkId: string }

export const NAMES = ['Mira', 'Tobin', 'Elsbeth', 'Corwin', 'Hanne', 'Jory', 'Petra', 'Aldous', 'Sunniva', 'Bram', 'Odile', 'Fenn', 'Greta', 'Lukas', 'Isolde', 'Marek', 'Wren', 'Cato', 'Yara', 'Dunstan']

function candidate(s: GameState): Clerk {
  const skill = Math.round(between(s, 0.15, 0.85) * 100) / 100
  return { id: nextId(s, 'k'), name: pick(s, NAMES), skill, wage: Math.round(8 + skill * 24 + rand(s) * 5), busyUntil: 0 }
}

export function initClerks(s: GameState): void {
  s.clerks = [{ id: nextId(s, 'k'), name: 'Tobin', skill: 0.4, wage: 15, busyUntil: 0 }]
  refreshCandidates(s)
}
export function refreshCandidates(s: GameState): void {
  s.candidates = [candidate(s), candidate(s), candidate(s)]
}

/** Ticks to serve one customer. */
export const serviceTime = (k: Clerk) => Math.round(26 - 12 * k.skill)
/** Share of the asking price a clerk holds on to when a customer bargains. */
export const holdRate = (skill: number) => 0.9 + 0.1 * skill

export function applyClerk(s: GameState, c: ClerkCommand): Result {
  if (c.type === 'hireClerk') {
    const k = s.candidates.find(x => x.id === c.candidateId)
    if (!k) return fail('That person is no longer looking for work.')
    if (s.clerks.length >= s.shop.clerkSlots) return fail('No room for another clerk.')
    s.candidates = s.candidates.filter(x => x !== k)
    s.clerks.push(k)
    log(s, 'info', `${k.name} joined as a clerk`)
    return OK
  }
  const k = s.clerks.find(x => x.id === c.clerkId)
  if (!k) return fail('That clerk no longer works here.')
  if (s.clerks.length === 1) return fail('The shop needs at least one clerk.')
  s.clerks = s.clerks.filter(x => x !== k)
  log(s, 'info', `${k.name} left the shop`)
  return OK
}
