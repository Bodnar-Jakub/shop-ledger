import type { GameState } from './types'

export const DAY = 720
export const dayOf = (tick: number) => Math.floor(tick / DAY) + 1
export function clockOf(tick: number): string {
  const m = 480 + (tick % DAY)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export const nextId = (s: GameState, prefix: string) => `${prefix}${s.nextId++}`
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
