import { log } from './log'
import type { GameState } from './types'

/** What was seen of the present day. A day only partly seen proves nothing. */
export interface Today {
  day: number
  /** Watched from its first moment. */
  whole: boolean
  /** No shelf has held anything. */
  bare: boolean
  /** Everyone who works here has rested. */
  idle: boolean
  /** Ticks on which every shelf held the same kind of goods, that kind, and ticks spent under a curse. */
  themed: number
  theme: string | null
  cursed: number
}
/** How far the tricky achievements have come. */
export interface Trials {
  /** Managed, by id. */
  done: string[]
  /** Steps in a row, by id. */
  run: Record<string, number>
  /** Why the last try ended. */
  why: Record<string, string>
  /** Missions won in all. A champion's own count starts again with each level. */
  won: number
  /** Stories finished since they were last begun anew. */
  told: string[]
  /** Townspeople who have held a grudge, and goblins who wanted to leave. */
  grudges: string[]
  low: string[]
  today: Today
}
export const newToday = (day: number, whole: boolean): Today => ({ day, whole, bare: true, idle: true, themed: 0, theme: null, cursed: 0 })
export const newTrials = (): Trials => ({ done: [], run: {}, why: {}, won: 0, told: [], grudges: [], low: [], today: newToday(1, true) })

export function reach(s: GameState, id: string): void {
  const t = s.world?.trials
  if (!t) return
  if (!t.done.includes(id)) t.done.push(id)
  delete t.run[id]
  delete t.why[id]
}
/** One more in a row. */
export function step(s: GameState, id: string, goal: number): void {
  const t = s.world?.trials
  if (!t || t.done.includes(id)) return
  t.run[id] = (t.run[id] ?? 0) + 1
  delete t.why[id]
  if (t.run[id] >= goal) reach(s, id)
}
/** A try has ended. Told in the log only when it had come somewhere, or when `loud`. */
export function broke(s: GameState, id: string, why: string, loud = false): void {
  const t = s.world?.trials
  if (!t || t.done.includes(id)) return
  const far = t.run[id] ?? 0
  if (!far && !loud) return
  delete t.run[id]
  t.why[id] = why
  if (far >= 2 || loud) log(s, 'info', `So close: ${why.charAt(0).toLowerCase()}${why.slice(1)}`)
}

const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x), map = (x: unknown): x is Record<string, any> => typeof x === 'object' && x !== null && !Array.isArray(x)
const names = (x: unknown) => Array.isArray(x) && x.every(v => typeof v === 'string')
export const trialsFit = (x: any): boolean => map(x) && [x.done, x.told, x.grudges, x.low].every(names) && map(x.run) && Object.values(x.run).every(num) && map(x.why) && Object.values(x.why).every(v => typeof v === 'string') && num(x.won) && x.won >= 0
  && map(x.today) && [x.today.day, x.today.themed, x.today.cursed].every(num) && ['whole', 'bare', 'idle'].every(k => typeof x.today[k] === 'boolean') && (x.today.theme === null || typeof x.today.theme === 'string')
