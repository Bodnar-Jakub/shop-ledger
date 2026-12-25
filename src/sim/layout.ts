/** Where everything stands, in metres. The street is at +z, the storeroom and yard at -z. */
export type Point = [x: number, z: number]
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export const rect = (x: number, z: number, w: number, d: number): Rect => ({ x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2 })

const T = 0.3
const along = (axis: 'x' | 'z', at: number, from: number, to: number): Rect =>
  axis === 'x' ? { x0: from, x1: to, z0: at - T / 2, z1: at + T / 2 } : { z0: from, z1: to, x0: at - T / 2, x1: at + T / 2 }

/** The front wall towards the street, and the wall behind the counter. */
export const FRONT = 7, EAST = 9
export const FLOOR: Rect = { x0: -6, z0: -4, x1: EAST, z1: FRONT }
export const STOREROOM: Rect = { x0: -6, z0: -9, x1: 1, z1: -4 }
export const YARD: Rect = { x0: 1, z0: -10, x1: 9, z1: -4 }
export const WORKSHOP: Rect = { x0: -12, z0: -9, x1: -6, z1: -4 }
export const STREET: Rect = { x0: -9, z0: FRONT, x1: 9, z1: FRONT + 4.5 }

/** The market, further along the street. Crates are never put down here. */
export const MARKET: Rect = { x0: 9, z0: FRONT, x1: 29.5, z1: FRONT + 4.5 }
/** The rival's shop: an open front with a counter towards the street. */
export const RIVAL_SHOP: Rect = { x0: 15, z0: 2.6, x1: 23, z1: FRONT }
export const RIVAL_FRONT: [from: number, to: number] = [16.8, 21.6]
export const RIVAL_COUNTER: Rect = rect(19.2, FRONT - 0.1, 4.8, 0.7)
export const RIVAL_WALLS: Rect[] = [
  along('z', RIVAL_SHOP.x0, RIVAL_SHOP.z0, FRONT + 0.15), along('z', RIVAL_SHOP.x1, RIVAL_SHOP.z0, FRONT + 0.15), along('x', RIVAL_SHOP.z0, RIVAL_SHOP.x0, RIVAL_SHOP.x1),
  along('x', FRONT, RIVAL_SHOP.x0, RIVAL_FRONT[0]), along('x', FRONT, RIVAL_FRONT[1], RIVAL_SHOP.x1),
]
/** Their prices, on the wall beside the counter, on your way there. */
export const PRICE_BOARD: Rect = rect(15.95, FRONT + 0.2, 1.1, 0.1)
/** Set back from the street, so there is room to stand before a stall. */
export const SETBACK = FRONT - 2
export const MARKET_FENCES: Rect[] = [along('x', SETBACK, EAST + 0.15, RIVAL_SHOP.x0), along('x', SETBACK, RIVAL_SHOP.x1, MARKET.x1 + 0.15), along('z', MARKET.x1, SETBACK, FRONT + 4.65)]
/** The market stalls, across the street but never in front of the rival. */
export const STALL_SPOTS: Point[] = [[11.9, 10.15], [24.4, 10.15], [27.5, 10.15]]
/** Set up on the day of a night market: yours first, a step closer to the street so there is room behind it, then two more. */
export const NIGHT_SPOTS: Point[] = [[15.3, 9.75], [18.3, 10.15], [21.3, 10.15]]
export const NIGHT_STALL = NIGHT_SPOTS[0]
export const nightRect = (i: number): Rect => rect(NIGHT_SPOTS[i][0], NIGHT_SPOTS[i][1], 2.3, 0.8)
export const stallRect = (i: number): Rect => rect(STALL_SPOTS[i][0], STALL_SPOTS[i][1], 2.3, 0.8)

/** Full-height walls of the building. */
export const WALLS: Rect[] = [
  along('x', FRONT, -6.15, -2.8), along('x', FRONT, -1.2, EAST + 0.15),
  along('z', -6, -9.15, -7.1), along('z', -6, -5.7, -4), along('z', -6, -4, FRONT + 0.15), along('z', EAST, -4.15, FRONT + 0.15),
  along('x', -4, -6, -1), along('x', -4, 0.4, 5.9), along('x', -4, 7.3, EAST),
  along('x', -9, -6.15, 1.15), along('z', 1, -9.15, -7.2), along('z', 1, -5.8, -4),
  along('x', -9, -12.15, -6), along('x', -4, -12.15, -6), along('z', -12, -9.15, -3.85),
]
/** Boarded up until the workshop is bought. */
export const WORKSHOP_DOOR: Rect = along('z', -6, -7.1, -5.7)
/** Low fences around the yard and the edge of the street. */
export const FENCES: Rect[] = [
  along('x', -10, 1, 9.15), along('z', 9, -10.15, -4), along('z', 1, -10.15, -9),
  along('x', FRONT + 4.5, -9.15, 29.65), along('z', -9, FRONT, FRONT + 4.65), along('x', FRONT, -9.15, -6),
]
/** Townsfolk round a fire and a lute player, across the street from the windows. */
export const FIRESIDE: Rect = { x0: 1.15, x1: 5.7, z0: FRONT + 3.45, z1: FRONT + 4.35 }
/** The hen house, in the corner of the yard. */
export const COOP: Rect = { x0: 1.16, x1: 2, z0: -4.98, z1: -4.16 }
export const COUNTER: Rect = rect(5, 0.9, 0.8, 3.2)
export const RACK: Rect = rect(-3.4, -8.5, 4, 0.8)

/** In corners, out of everyone's way. */
export const BARRELS: Point[] = [[8.45, -9.55], [8.5, -8.75], [8.5, -3.4], [8.45, 6.45], [-7, 7.6], [-11.5, -4.6], [-6.5, -4.45]]

export const FORGE: Rect = rect(-10.8, -8.3, 1.7, 1)
export const ANVIL: Rect = rect(-9.1, -7.9, 0.7, 0.45)
export const BENCH: Rect = rect(-9, -4.55, 2.4, 0.75)
export const WORKSHOP_THINGS = [FORGE, ANVIL, BENCH]
/** Where a helper stands to work. */
export const FORGE_SPOT: Point = [-9.9, -7.1]
export const BENCH_SPOT: Point = [-9, -5.6]
export const RACK_SPOT: Point = [-3.4, -7.6]
export const TILL_SPOTS: Point[] = [[5.9, 0], [5.9, 1.5], [5.9, 2.3]]
/** Where golems stand when they have nothing to do: low plinths along the west wall of the workshop, flat enough to step over. */
export const PLINTHS: Point[] = [[-11.5, -7.1], [-11.5, -6.2], [-11.5, -5.3]]
/** A fourth golem, with everburning coal, rests beside them. */
export const BESIDE: Point = [-10.7, -6.2]
/** Where a guardian stands, just inside the front door and out of the way of whoever comes in. */
export const GUARD_SPOT: Point = [-0.6, 6.4]
/** Where helpers wait for work. */
export const REST_SPOTS: Point[] = [[-5.2, -5], [-4.3, -5], [-3.4, -5], [-2.5, -5], [-1.6, -5], [-4.75, -5.9], [-3.85, -5.9], [-2.95, -5.9], [-2.05, -5.9], [-5.2, -6.6]]

export interface ShelfPlace { x: number; z: number; /** Way it faces. */ dx: number; dz: number }
export const SHELVES: ShelfPlace[] = [
  { x: -5.5, z: -1.2, dx: 1, dz: 0 },
  { x: -5.5, z: 2.4, dx: 1, dz: 0 },
  { x: -3, z: -3.5, dx: 0, dz: 1 },
  { x: 3.1, z: -3.5, dx: 0, dz: 1 },
]
export const shelfRect = (p: ShelfPlace): Rect => rect(p.x, p.z, p.dx ? 0.7 : 2.4, p.dx ? 2.4 : 0.7)
/** Where a customer stands to look at a shelf. */
export const browseSpot = (i: number, side: number): Point => {
  const p = SHELVES[i]
  return [p.x + p.dx * 1.15 + (p.dx ? 0 : side), p.z + p.dz * 1.15 + (p.dx ? side : 0)]
}

export const OUTSIDE: Point = [-7.5, 10]
export const DOOR: Point = [-2, 8]
export const INSIDE: Point = [-2, 6]
export const QUEUE_PLACES: Point[] = [[4.15, 0.4], [4.15, 1.5], [4.15, 2.6], [4.15, 3.7], [3, 3.9]]
/** Steps out of the queue without walking through it. */
export const ASIDE: Point = [2.8, 0.6]
export const START: Point = [6.3, 0.6]

/** Where finished crafts are left. */
export const madeSpot = (i: number): Point => [-7.1 - (i % 2) * 0.9, -8.4 + Math.floor(i / 2) * 0.8]
export const crateSpot = (i: number): Point => [2.4 + (i % 6) * 1.1, -9 + (Math.floor(i / 6) % 3) * 1.1]
const within = (r: Rect, [x, z]: Point) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1
/** The hatch in the storeroom floor, and where the cellar leaves its gifts. */
export const HATCH: Rect = rect(-0.3, -8.1, 1.3, 1.1)
export const HATCH_SIDE: Point[] = [[0.45, -7], [-1, -7], [-0.3, -6.9], [-1.65, -7]]
/** Where champions wait, and the gate they come back through. */
export const HERO_SPOTS: Point[] = [[-5.3, 6.1], [-5.3, 5.3], [-3.4, 6.2]]
export const GATE: Point = [8.4, -5.2]
export const BOARD: Rect = rect(-4.35, FRONT - 0.22, 1.5, 0.12)
/** Anywhere a crate may be put down. */
export const onGround = (p: Point) => p.every(Number.isFinite) && [FLOOR, STOREROOM, YARD, STREET, WORKSHOP].some(r => within(r, p))
