import { BARRELS, rect, COUNTER, FENCES, HATCH, type Point, RACK, type Rect, SHELVES, shelfRect, WALLS, WORKSHOP_DOOR, WORKSHOP_THINGS } from './layout'
import type { GameState } from './types'

export const hasWorkshop = (s: GameState) => s.upgrades.includes('workshop')
const KEGS = BARRELS.map(([x, z]) => rect(x, z, 0.6, 0.6))
const CLOSED = [...WALLS, WORKSHOP_DOOR]
/** Full-height walls. Until the workshop is opened its doorway is one. */
export const wallsOf = (s: GameState): Rect[] => (hasWorkshop(s) ? WALLS : CLOSED)
export const colliders = (s: GameState): Rect[] => [...wallsOf(s), ...FENCES, COUNTER, RACK, HATCH, ...KEGS, ...(hasWorkshop(s) ? WORKSHOP_THINGS : []), ...s.world!.shelves.map((_, i) => shelfRect(SHELVES[i]))]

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
  [-0.3, -3.3], [-0.3, -4.7], [4.3, -3.3], [4.3, -4.7], [0.2, -6.5], [1.8, -6.5], [-5.2, -6.4], [-6.8, -6.4],
  [3.6, -1.4], [1.5, -1.4], [-2, 4.2], [-2, 5.8], [-1, 0.4], [-3.4, -7.4], [-9, -6.4],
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
