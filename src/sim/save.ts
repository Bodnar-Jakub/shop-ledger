import { newGame } from './engine'
import type { GameState } from './types'

export const SAVE_VERSION = 1
export const serialize = (s: GameState): string => JSON.stringify(s)

const kindOf = (x: unknown) => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x)

/** Checks a save against the shape of a fresh game before trusting it. */
export function deserialize(text: string): { ok: true; state: GameState } | { ok: false; error: string } {
  let data: unknown
  try { data = JSON.parse(text) } catch { return { ok: false, error: 'This save is damaged and cannot be read.' } }
  if (kindOf(data) !== 'object') return { ok: false, error: 'This save is damaged and cannot be read.' }
  const d = data as Record<string, unknown>
  if (d.version !== SAVE_VERSION) return { ok: false, error: 'This save was made by a different version of the game.' }
  for (const [key, value] of Object.entries(newGame(0))) {
    if (kindOf(d[key]) !== kindOf(value)) return { ok: false, error: `This save is damaged (${key}).` }
  }
  return { ok: true, state: data as GameState }
}
