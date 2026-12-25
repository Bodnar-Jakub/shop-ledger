import { dayOf } from './state'
import type { GameState } from './types'

/** Four seasons of ten days, one after the other. They follow from the day alone, so a save needs to keep nothing. */
export const SEASON_DAYS = 10
export const SEASON_IDS = ['spring', 'summer', 'autumn', 'winter'] as const
export type SeasonId = (typeof SEASON_IDS)[number]
/** The season on a day. Day 1 is the first day of spring. */
export const seasonOn = (day: number): SeasonId => SEASON_IDS[Math.floor((Math.max(1, day) - 1) / SEASON_DAYS) % 4]
export const seasonOf = (s: GameState): SeasonId => seasonOn(dayOf(s.tick))
