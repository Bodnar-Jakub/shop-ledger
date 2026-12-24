import { FRONT, type Point } from '../sim/layout'

/** The lane behind the low wall, in front of the houses. Nobody who shops ever goes there, so nobody is in the way. */
export const LANE = { near: FRONT + 5.45, mid: FRONT + 6.25, far: FRONT + 7, from: -23.4, to: 48.6, deep: 5 }
/** How far it is from behind the first house to behind the last. */
export const LENGTH = LANE.to - LANE.from + 2 * LANE.deep
export interface Spot { at: Point; /** Which way they face. */ dx: number; dz: number }
/** Where someone is after so many metres. They come round the corner of one end house and leave round the other. */
export function along(line: number, east: boolean, gone: number): Spot {
  const u = Math.min(LENGTH, Math.max(0, gone)), a = east ? LANE.from : LANE.to, b = east ? LANE.to : LANE.from, way = east ? 1 : -1
  if (u < LANE.deep) return { at: [a, line + LANE.deep - u], dx: 0, dz: -1 }
  if (u > LENGTH - LANE.deep) return { at: [b, line + u - (LENGTH - LANE.deep)], dx: 0, dz: 1 }
  return { at: [a + way * (u - LANE.deep), line], dx: way, dz: 0 }
}

export const CART = 1.3, RACE = 3
/** Seconds from one cart to the next. Between them young goblins run past, so the two never meet. */
export const ROUND = 120
const RACING = LENGTH / CART + 4
/** What is on the crown of the lane at this moment, and how far along it. */
export function passing(time: number): { cart: number | null; race: number | null; east: boolean } {
  const n = Math.floor(time / ROUND), t = time - n * ROUND
  return { cart: t < LENGTH / CART ? t * CART : null, race: t >= RACING && (t - RACING) * RACE < LENGTH + 2 ? (t - RACING) * RACE : null, east: n % 2 === 0 }
}
/** Moves everyone on one line along, first the one furthest ahead. Whoever stops holds up those behind, who keep their distance. */
export function advance(gone: number[], stopped: boolean[], step: number, room = 1.7): number[] {
  return gone.map((g, i) => {
    if (stopped[i]) return g
    const ahead = Math.min(...gone.map((o, j) => (j !== i && o >= g && (o > g || j < i) ? o - g : Infinity)))
    return ahead - step < room ? g : g + step
  })
}
