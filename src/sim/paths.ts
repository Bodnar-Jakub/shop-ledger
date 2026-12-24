import { BARRELS, browseSpot, rect, COUNTER, COOP, FENCES, FIRESIDE, HATCH, MARKET_FENCES, NIGHT_SPOTS, nightRect, RIVAL_COUNTER, RIVAL_WALLS, STALL_SPOTS, stallRect, OUTSIDE, type Point, QUEUE_PLACES, RACK, type Rect, SHELVES, shelfRect, WALLS, WORKSHOP_DOOR, WORKSHOP_THINGS } from './layout'
import { isMarketDay } from './night'
import { dayOf } from './state'
import type { GameState } from './types'

export const hasWorkshop = (s: GameState) => s.upgrades.includes('workshop')
const KEGS = BARRELS.map(([x, z]) => rect(x, z, 0.6, 0.6))
const OPENED = [...WALLS, ...RIVAL_WALLS], CLOSED = [...OPENED, WORKSHOP_DOOR]
const STREET_THINGS = [...FENCES, ...MARKET_FENCES, RIVAL_COUNTER, FIRESIDE, COOP, ...STALL_SPOTS.map((_, i) => stallRect(i))]
/** Full-height walls. Until the workshop is opened its doorway is one. */
export const wallsOf = (s: GameState): Rect[] => (hasWorkshop(s) ? OPENED : CLOSED)
const NIGHT_THINGS = NIGHT_SPOTS.map((_, i) => nightRect(i))
/** On market days the night stalls stand there from the morning. Helpers never go that far, so `net` need not know. */
export const colliders = (s: GameState): Rect[] => [...(isMarketDay(dayOf(s.tick)) ? NIGHT_THINGS : []), ...wallsOf(s), ...STREET_THINGS, COUNTER, RACK, HATCH, ...KEGS, ...(hasWorkshop(s) ? WORKSHOP_THINGS : []), ...s.world!.shelves.map((_, i) => shelfRect(SHELVES[i]))]

/** Whether something stands between two points, with some room to spare on each side. */
export function blocked([ax, az]: Point, [bx, bz]: Point, all: Rect[] = CLOSED, pad = 0): boolean {
  return all.some(r => {
    let near = 0, far = 1
    for (const [o, d, lo, hi] of [[ax, bx - ax, r.x0 - pad, r.x1 + pad], [az, bz - az, r.z0 - pad, r.z1 + pad]]) {
      if (Math.abs(d) < 1e-9) { if (o <= lo || o >= hi) return false; continue }
      const a = (lo - o) / d, b = (hi - o) / d
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
    }
    return near < far
  })
}

const PAD = 0.22
/** Turning points: both sides of every door, and the end of the counter. */
const NODES: Point[] = [
  [-0.3, -3.3], [-0.3, -4.7], [6.6, -3.3], [6.6, -4.7], [0.2, -6.5], [1.8, -6.5], [-5.2, -6.4], [-6.8, -6.4],
  [6, -1.4], [3.9, -1.4], [-2, 6.2], [-2, 7.8], [-1, 0.4], [-3.4, -7.4], [-9, -6.4],
]
interface Net { all: Rect[]; links: number[][] }
const nets = new Map<string, Net>()
const far = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
function net(s: GameState): Net {
  const key = `${hasWorkshop(s)}${s.world!.shelves.length}`
  let n = nets.get(key)
  if (!n) {
    const all = colliders(s)
    nets.set(key, (n = { all, links: NODES.map((a, i) => NODES.flatMap((b, j) => (i !== j && !blocked(a, b, all, PAD) ? [j] : []))) }))
  }
  return n
}

/** Points to walk through from one place to another. */
export function route(s: GameState, from: Point, to: Point): Point[] {
  const { all, links } = net(s), walls = wallsOf(s)
  if (!blocked(from, to, all, PAD)) return [to]
  // Standing close to furniture is fine at either end; only walls must never be crossed.
  const see = (p: Point) => { const wide = NODES.map(n => !blocked(p, n, all, PAD)); return wide.some(Boolean) ? wide : NODES.map(n => !blocked(p, n, walls)) }
  const start = see(from), end = see(to)
  const cost = NODES.map((n, i) => (start[i] ? far(from, n) : Infinity)), back = NODES.map(() => -1), open = new Set(NODES.keys())
  while (open.size) {
    let i = -1
    for (const k of open) if (i < 0 || cost[k] < cost[i]) i = k
    open.delete(i)
    if (cost[i] === Infinity) break
    for (const j of links[i]) if (cost[i] + far(NODES[i], NODES[j]) < cost[j]) { cost[j] = cost[i] + far(NODES[i], NODES[j]); back[j] = i }
  }
  let best = -1, least = Infinity
  NODES.forEach((n, i) => { const c = cost[i] + far(n, to); if (end[i] && c < least) { least = c; best = i } })
  const path: Point[] = [to]
  for (let i = best; i >= 0; i = back[i]) path.unshift(NODES[i])
  return path
}

/** The shop grew in 2.5.0: the front wall moved 2 metres out, and the counter 2.4 to the side. */
const shift = ([x, z]: Point): Point => (z > 5 ? [x, z + 2] : z > -4 && x > 1.5 ? [x + 2.4, z] : [x, z])
/** Fits a save from the smaller shop into this one. Everyone stands where they were going, and nothing lies inside furniture. */
export function spread(s: GameState): void {
  const w = s.world!, all = colliders(s)
  const clear = (p: Point): Point => {
    const free = ([x, z]: Point) => !all.some(r => x > r.x0 - 0.35 && x < r.x1 + 0.35 && z > r.z0 - 0.35 && z < r.z1 + 0.35), walls = wallsOf(s)
    for (let d = 0; d < 3; d += 0.1) for (let a = 0; a < 16; a++) {
      const q: Point = [p[0] + Math.cos((a * Math.PI) / 8) * d, p[1] + Math.sin((a * Math.PI) / 8) * d]
      // Never through a wall into another room.
      if (free(q) && !blocked(p, q, walls)) return q
    }
    return p
  }
  // What stood free before and still does stays exactly where it was.
  for (const c of w.crates) if (c.z > -4) [c.x, c.z] = clear(shift([c.x, c.z]))
  for (const c of w.customers) c.path = [c.place >= 0 ? QUEUE_PLACES[c.place] : c.state === 'leaving' ? OUTSIDE : browseSpot(c.shelf, 0)]
  for (const h of w.helpers) h.path = [shift(h.path.at(-1)!)]
}
