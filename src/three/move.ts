import { COUNTER, FENCES, type Point, RACK, type Rect, SHELVES, shelfRect, WALLS } from '../sim/layout'
import type { GameState } from '../sim/types'

export const RADIUS = 0.3
const FIXED = [...WALLS, ...FENCES, COUNTER, RACK]

export const colliders = (s: GameState): Rect[] => [...FIXED, ...s.world!.shelves.map((_, i) => shelfRect(SHELVES[i]))]
const inside = (r: Rect, x: number, z: number) => x > r.x0 - RADIUS && x < r.x1 + RADIUS && z > r.z0 - RADIUS && z < r.z1 + RADIUS

/** Moves out of anything overlapping by the shortest way that ends up free. */
function free(p: Point, all: Rect[]): Point {
  if (!all.some(r => inside(r, ...p))) return p
  for (let d = 0.1; d < 3; d += 0.1) for (let a = 0; a < 16; a++) {
    const q: Point = [p[0] + Math.cos((a * Math.PI) / 8) * d, p[1] + Math.sin((a * Math.PI) / 8) * d]
    if (!all.some(r => inside(r, ...q)) && q[0] > -8.5 && q[0] < 8.5 && q[1] > -9.5 && q[1] < 9) return q
  }
  return p
}

/** Walks in short steps, one axis at a time, so walls are slid along and never jumped through. */
export function move(from: Point, dx: number, dz: number, all: Rect[]): Point {
  let [x, z] = free(from, all)
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.1))
  for (let i = 0; i < n; i++) {
    if (!all.some(r => inside(r, x + dx / n, z))) x += dx / n
    if (!all.some(r => inside(r, x, z + dz / n))) z += dz / n
  }
  return [x, z]
}

/** How far the camera can go in a direction before it meets a wall. */
export function cameraRoom(from: Point, dir: Point, want: number): number {
  const pad = 0.2
  let best = want
  for (const r of WALLS) {
    let near = 0, far = best
    for (const [o, d, lo, hi] of [[from[0], dir[0], r.x0 - pad, r.x1 + pad], [from[1], dir[1], r.z0 - pad, r.z1 + pad]]) {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) near = Infinity; continue }
      const a = (lo - o) / d, b = (hi - o) / d
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
    }
    if (near <= far) best = Math.min(best, near)
  }
  return Math.max(0, best)
}
