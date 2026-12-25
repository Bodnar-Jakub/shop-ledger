import { type Personality, PERSONALITIES } from './haggle'
import { perk } from './stars'
import { clamp, dayOf } from './state'
import type { GameState } from './types'

/** The people of the town. Each keeps the same face and temper for a whole game, and remembers how you treat them. */
export const FOLK = [
  'Mira', 'Tobin', 'Elsbeth', 'Corwin', 'Hanne', 'Jory', 'Petra', 'Aldous', 'Sunniva', 'Bram', 'Odile', 'Fenn', 'Greta', 'Lukas', 'Isolde', 'Marek', 'Wren', 'Cato', 'Yara', 'Dunstan',
  'Agnes', 'Osric', 'Tilda', 'Radek', 'Maud', 'Ivo', 'Sable', 'Hollis', 'Birgit', 'Emeric', 'Nell', 'Casimir', 'Rosalind', 'Garrick', 'Ysolt', 'Piers', 'Linnea', 'Wystan', 'Dagny', 'Thaddeus',
  // Arrived in 2.5.0. New names go in at the end, so nobody in an older game changes.
  'Ada', 'Ulric', 'Fiora', 'Gunnar', 'Hester', 'Ambrose', 'Katla', 'Leofric', 'Marguerite', 'Nils', 'Orla', 'Percival', 'Quilla', 'Roland', 'Sigrid', 'Torben', 'Una', 'Viggo', 'Willa', 'Yorick',
  'Zelda', 'Alaric', 'Beatrix', 'Cedric', 'Delphine', 'Edmund', 'Freya', 'Godwin', 'Helga', 'Ingmar', 'Jocasta', 'Kester', 'Lorcan', 'Mabel', 'Norbert', 'Ottilie', 'Phineas', 'Rhoswen', 'Stellan', 'Verity',
]
/** Those with softer faces: no beards, and more often a dress. It changes nothing but how they look. */
const SOFT = new Set(['Mira', 'Elsbeth', 'Hanne', 'Petra', 'Sunniva', 'Odile', 'Greta', 'Isolde', 'Wren', 'Yara', 'Agnes', 'Tilda', 'Maud', 'Sable', 'Birgit', 'Nell', 'Rosalind', 'Ysolt', 'Linnea', 'Dagny',
  'Ada', 'Fiora', 'Hester', 'Katla', 'Marguerite', 'Orla', 'Quilla', 'Sigrid', 'Una', 'Willa', 'Zelda', 'Beatrix', 'Delphine', 'Freya', 'Helga', 'Jocasta', 'Mabel', 'Ottilie', 'Rhoswen', 'Verity'])
export const softOf = (name: string) => SOFT.has(name)
/** The first townspeople, from before there were twice as many. */
export const FIRST_FOLK = 40
export interface Regular { visits: number; bought: number; /** Haggles you have had with them yourself. */ talks: number; /** From -5, a grudge, to 5, a friend. */ regard: number; /** The day they last came by. */ last: number }

/** A whole number made from text. Used where a choice must not touch the dice. */
export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}
/** Newcomers count from 100,000 up, and are drawn from hair and colours of their own. */
export const NEWCOMER = 100_000
export const lookOf = (s: GameState, name: string) => (hash(`${s.seed} ${name} look`) % NEWCOMER) + (FOLK.indexOf(name) >= FIRST_FOLK ? NEWCOMER : 0)
export const temperOf = (s: GameState, name: string): Personality => PERSONALITIES[hash(`${s.seed} ${name} temper`) % PERSONALITIES.length]

export const regularOf = (s: GameState, name: string): Regular | undefined => (Object.hasOwn(s.world!.folk, name) ? s.world!.folk[name] : undefined)
export const regardOf = (s: GameState, name: string): number => regularOf(s, name)?.regard ?? 0
const knownAs = (s: GameState, name: string): Regular => regularOf(s, name) ?? (s.world!.folk[name] = { visits: 0, bought: 0, talks: 0, regard: 0, last: 0 })

/** They walk in. What happened before fades a little each time. */
export function greet(s: GameState, name: string): Regular {
  const r = knownAs(s, name)
  r.visits++
  r.regard *= 0.85 + perk(s.world, 'friendly')
  r.last = dayOf(s.tick)
  return r
}
export function feel(s: GameState, name: string, by: number): void {
  const r = knownAs(s, name)
  r.regard = clamp(r.regard + by, -5, 5)
}
export function bought(s: GameState, name: string): void { knownAs(s, name).bought++; feel(s, name, 0.8) }
export const talked = (s: GameState, name: string): void => { knownAs(s, name).talks++ }

export const FRIEND = 2, GRUDGE = -1.5
/** A friend pays up to 3% more in a haggle and waits longer. A grudge does the opposite. */
export const warmth = (s: GameState, name: string) => 1 + regardOf(s, name) * 0.006
export const calm = (s: GameState, name: string) => Math.round(regardOf(s, name) * 4)
/** By the second talk you know what someone is like. It took a third while there were half as many people. */
export const readable = (s: GameState, name: string) => (regularOf(s, name)?.talks ?? 0) > 1

export const folkFit = (x: unknown): boolean => typeof x === 'object' && x !== null && !Array.isArray(x)
  && Object.values(x).every((r: any) => typeof r === 'object' && r !== null && [r.visits, r.bought, r.talks, r.regard, r.last].every(v => typeof v === 'number' && Number.isFinite(v)))
