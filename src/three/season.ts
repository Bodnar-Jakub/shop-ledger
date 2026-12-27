import { type BufferGeometry, CanvasTexture, Color, Euler, Float32BufferAttribute, BufferGeometry as Shape, Group, InstancedMesh, Matrix4, Mesh, type MeshStandardMaterial, Points, PointsMaterial, Quaternion, Vector3 } from 'three'
import { BARRELS, EAST, FENCES, FLOOR, FRONT, type Point, type Rect, RIVAL_SHOP, SETBACK, STALL_SPOTS, STOREROOM, WORKSHOP } from '../sim/layout'
import type { SeasonId } from '../sim/seasons'
import { box, build, cone, detail, model, oval, type Part, turned } from './models'
import { dress, lavish, litter, raw, within } from './outdoors'
import { sheet } from './rig'

/** Trees of the wood around, with their heights. */
export const PINES: [x: number, z: number, h: number][] = [[-13, -13, 5.5], [-8.5, -12.6, 6.8], [-3.6, -13.5, 6], [1.8, -12.5, 7.2], [5.6, -14, 5.8], [9.8, -12, 6.6], [12.4, -8.8, 5.6], [13.5, -3.2, 7], [12.6, 1.6, 6], [17, -1.6, 6.8], [21.4, -0.6, 6], [25.6, 1.8, 7.2], [28.6, 3.6, 5.8], [32, 5.5, 6.6], [32.4, 9.6, 6.2], [-14.5, -7.5, 6.6], [-15, -1.4, 5.4], [-12.6, 1.8, 6.2]]
/** What the ground and the roofs are multiplied by. Over 1 makes them paler than their own pattern. */
export interface Tint { ground: [number, number, number]; stones: [number, number, number]; roofs: [number, number, number] }
export const TINTS: Record<SeasonId, Tint> = {
  spring: { ground: [0.86, 1.12, 0.74], stones: [1, 1, 1], roofs: [1, 1, 1] }, summer: { ground: [1, 1, 1], stones: [1, 1, 1], roofs: [1, 1, 1] },
  autumn: { ground: [1.16, 0.95, 0.72], stones: [1.04, 0.98, 0.9], roofs: [1.05, 0.96, 0.88] }, winter: { ground: [3.6, 4.5, 6.2], stones: [1.55, 1.7, 2], roofs: [4.6, 5.4, 6.8] },
}
type Where = 'street' | 'yard' | 'market'
const SNOW = '#aebbd0', SNOW2 = '#9dabc3', ICE = '#a9c0dc'
/** Always the same numbers, evenly spread. */
const even = (i: number, k = 0.618) => (i * k) % 1
/** Lies on whatever is under it as snow does. */
const snow = (g: BufferGeometry, colour = SNOW): Part => [g, colour, [0, 0, 0], undefined, 0, 0, 'snow']
/** A soft ridge along a line: snow or leaves that the wind has left. It swells and thins, and runs out towards both ends. */
function ridge([x0, z0]: Point, [x1, z1]: Point, wide: number, high: number, y = 0, seed = 0): BufferGeometry {
  const long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(3, Math.round(long / (detail.rough ? 0.8 : 0.19))), rows = detail.rough ? 5 : 11, [lx, lz] = [(x1 - x0) / long, (z1 - z0) / long]
  return sheet(n + 1, rows, false, (r, c) => {
    const t = r / n, at = t * long, a = (c / (rows - 1)) * 2 - 1, end = Math.min(1, Math.min(t, 1 - t) * long / 0.35 + 0.02) ** 0.5, swell = 0.74 + 0.2 * Math.sin(at * 2.1 + seed * 1.7) + 0.1 * Math.sin(at * 5.3 + seed) + 0.05 * Math.sin(at * 11 + a * 3)
    const w = (wide / 2) * a * (0.84 + 0.12 * Math.sin(at * 2.9 + seed + Math.sign(a)) + 0.07 * Math.sin(at * 7.7 + seed * 2 + a)) * (0.4 + 0.6 * end)
    return [x0 + lx * at - lz * w, y + high * swell * end * (1 - Math.abs(a) ** 2.4) - (Math.abs(a) === 1 ? 0.006 : 0), z0 + lz * at + lx * w]
  })
}
/** A patch of thin snow with a ragged edge. */
const drift = (rx: number, rz: number, seed: number) => sheet(6, 56, true, (r, c) => {
  const a = (c / 56) * Math.PI * 2, k = (5 - r) / 5, ragged = 1 + k * k * (0.16 * Math.sin(a * 2 + seed) + 0.11 * Math.sin(a * 3 + seed * 2) + 0.07 * Math.sin(a * 7 + seed * 3) + 0.04 * Math.sin(a * 13 + seed))
  return [Math.cos(a) * rx * k * ragged, 0.03 * (1 - k ** 3) - 0.004, Math.sin(a) * -rz * k * ragged]
})
/** How many of something small there are: a third on low graphics. */
const some = (n: number) => (detail.rough ? Math.ceil(n / 3) : n)
/** Small things that lie or grow about by the hundred: which shape, where, and its colour. */
type Sown = [node: string, at: Matrix4, colour: Color]
const put = (x: number, y: number, z: number, rx: number, ry: number, rz: number, size: number, wide = 1) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), new Vector3(size * wide, size, size))
const tone = (hex: string, k = 1) => new Color(hex).multiplyScalar(k)
/** Leaves strewn over a patch of ground, most of them along its edges. */
const strewn = (r: Rect, n: number, size: number, colours: string[], seed: number, wide = 1): Sown[] => Array.from({ length: some(n) }, (_, i): Sown => {
  const u = even(i + seed, 0.7548), v = even(i + seed, 0.5698), pull = (t: number) => 0.5 + (Math.sign(t - 0.5) * Math.abs((t - 0.5) * 2) ** 0.5) / 2
  return ['leaf', put(r.x0 + (r.x1 - r.x0) * u, 0.007 + even(i, 0.29) * 0.008, r.z0 + (r.z1 - r.z0) * pull(v), Math.sin(i) * 0.16, i * 2.4, Math.sin(i * 1.7) * 0.2, size * (0.75 + even(i, 0.37) * 0.6), wide), tone(colours[i % colours.length], 2 * (0.65 + even(i, 0.83) * 0.6))]
})
const FALLEN = ['#a14c1c', '#b8762a', '#7a2c16', '#a88430', '#8c3a1a', '#6b4a24'], PETALS = ['#e6b6c4', '#efd8dc', '#d79aae']

/** Broad trees among the pines, whose crowns tell the time of year. */
export const TREES: { at: Point; h: number; where: Where }[] = [
  { at: [-7.6, 4.9], h: 5.6, where: 'street' }, { at: [-10.9, 12.9], h: 4.8, where: 'street' }, { at: [10.7, -6.4], h: 5, where: 'yard' }, { at: [4.4, -11.6], h: 4.6, where: 'yard' }, { at: [12.2, 3.7], h: 5, where: 'market' }, { at: [26.4, 3.8], h: 5.4, where: 'market' },
]
/** Snow on top of a fence or a wall. */
const capped = (all: Rect[]): Part[] => all.map((r, i): Part => {
  const low = r.z0 > FRONT + 3, wide = r.x1 - r.x0 > r.z1 - r.z0, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2, thick = wide ? r.z1 - r.z0 : r.x1 - r.x0
  return [ridge(wide ? [r.x0, z] : [x, r.z0], wide ? [r.x1, z] : [x, r.z1], thick + 0.2, low ? 0.075 : 0.13, low ? 0.6 : 1.56, i), SNOW, [0, 0, 0], undefined, 0, 0, 'snow']
})
const icicles = (x0: number, x1: number, y: number, z: number, gap = 0.31): Part[] => Array.from({ length: Math.floor((x1 - x0) / gap) }, (_, i): Part => { const long = 0.08 + even(i, 0.73) ** 2 * 0.3; return [cone(0.014 + long * 0.035, long, 7), ICE, [x0 + (i + even(i, 0.41)) * gap, y - long / 2, z], [Math.PI, 0, 0], 0.03, -0.9, 'ceramic'] })
const pumpkin = (x: number, y: number, z: number, r: number, i: number): Part => [model('trees', 'pumpkin').clone().scale(r, r * (0.8 + even(i, 0.4) * 0.3), r).rotateY(i * 2), ['#ffffff', '#e8cfae', '#d8d8b0'][i % 3], [x, y, z], [0, 0, (even(i, 0.7) - 0.5) * 0.2]]
/** Corn bound with a cord, leaning on a wall behind it. */
const sheaf = (x: number, z: number, tall = 1): Part => [model('trees', 'sheaf').clone().scale(1, tall, 1).rotateY(x * 3), '#ffffff', [x, 0, z], [-0.06, 0, 0.03]]

/** Clay pots by the wall while things grow: a few seedlings in spring, a row in full flower in summer. */
const POTS: Record<'spring' | 'summer', [x: number, r: number][]> = { spring: [[2.3, 0.12], [2.66, 0.09]], summer: [[2.24, 0.14], [2.62, 0.11], [2.94, 0.12], [-0.6, 0.15]] }
const pot = (x: number, r: number): Part[] => [[turned([[0.001, 0], [r * 0.68, 0], [r * 0.95, r * 1.5], [r * 1.08, r * 1.52], [r * 1.1, r * 1.8], [r * 0.98, r * 1.8], [r * 0.92, r * 1.6], [0.001, r * 1.58]], 28), '#8a4f35', [x, 0, FRONT + 0.28], [0, x * 7, 0], 0, 0, 'clay']]
/** What lies on the three boxes under the shop windows in winter. */
const iced = (): Part[] => [1.2, 4, 6.8].flatMap((x, w): Part[] => [snow(ridge([x - 0.72, FRONT + 0.3], [x + 0.72, FRONT + 0.3], 0.3, 0.09, 1.225, w)), snow(ridge([x - 0.86, FRONT + 0.28], [x + 0.86, FRONT + 0.28], 0.2, 0.05, 1.385, w + 3), SNOW2), ...icicles(x - 0.68, x + 0.68, 1.04, FRONT + 0.4, 0.17).map(([g, c, at, ...rest]): Part => [g.scale(0.7, 0.45, 0.7), c, [at[0], 1, at[2]], ...rest])])
/** And what grows in them for the rest of the year. */
function boxes(season: SeasonId): Sown[] {
  if (season === 'winter') return []
  const bloom = [['#c9543f', '#e0a23c'], ['#8f6fc0', '#d9d0c0'], ['#d07a96', '#c9543f']], young = [['#e6c84f', '#e8dcc8'], ['#d98aa6', '#e8dcc8'], ['#8f7fd0', '#e6c84f']], full = season === 'spring', dry = season === 'autumn'
  return [1.2, 4, 6.8].flatMap((x, w) => {
    const heads = some(full ? 34 : dry ? 9 : 24), z = (i: number) => FRONT + 0.23 + even(i, 0.755) * 0.15, along = (i: number) => x - 0.62 + even(i + w * 5) * 1.24
    return [
      ...Array.from({ length: some(16) }, (_, i): Sown => ['green', put(along(i), 1.2, z(i + 3), 0, i * 2.1, 0, 0.8 + even(i, 0.3) * 0.5), tone(dry ? '#8a7038' : full ? '#a8d070' : '#8fae66', 1.5)]),
      ...Array.from({ length: heads }, (_, i): Sown => ['flower' + ((i + w) % 3), put(along(i + 20), 1.2 + even(i, 0.41) * 0.05, z(i), (even(i, 0.3) - 0.3) * 0.7, (even(i, 0.77) - 0.5) * 1.5, 0, 0.95 + even(i, 0.53) * 0.6), tone((full ? young : bloom)[w][i % 3 ? 0 : 1], dry ? 0.7 : 1.35)]),
      ...Array.from({ length: some(dry ? 5 : 9) }, (_, i): Sown => ['trail', put(along(i * 3), 1.23, FRONT + 0.405, 0, (even(i, 0.3) - 0.5) * 0.4, 0, 0.55 + even(i, 0.7) * 0.6), tone(dry ? '#86682e' : full ? '#a6cc72' : '#7f9f5c', 1.4)]),
    ]
  })
}
/** Leaves, petals and flowers of a season, by the place they are seen from. None is solid. */
export function sown(season: SeasonId): Record<Where, Sown[]> {
  const street = boxes(season), yard: Sown[] = [], market: Sown[] = []
  if (season === 'spring' || season === 'summer') POTS[season].forEach(([x, r], k) => { for (let i = 0; i < some(season === 'spring' ? 7 : 13); i++) { const a = i * 2.4, d = r * 0.8 * Math.sqrt(even(i, 0.43)), at = (y: number, size: number) => put(x + Math.cos(a) * d, r * 1.55 + y, FRONT + 0.28 + Math.sin(a) * d, Math.sin(a) * 0.5, a, 0, size); street.push(i % 3 ? ['flower' + (k % 3), at(0.02, 1 + even(i, 0.3) * 0.6), tone(['#c9543f', '#e6c84f', '#a894d8', '#e0a23c'][k], 1.3)] : ['green', at(0, 0.9), tone('#8fae66', 1.5)]) } })
  const wild = (x0: number, x1: number, z: number, n: number, list: Sown[]) => { for (let i = 0; i < some(n); i++) list.push(['flower' + (i % 3), put(x0 + even(i) * (x1 - x0), 0, z + (even(i, 0.755) - 0.5) * 0.16, 0, i, 0, 0.8 + even(i, 0.37) * 0.7), tone(['#e6c84f', '#e8dcc8', '#d98aa6', '#a894d8'][i % 4], 1.2)]) }
  if (season === 'spring' || season === 'summer') { const k = season === 'spring' ? 1 : 0.4; wild(-8.7, 0.7, FRONT + 4.27, 34 * k, street); wild(6.1, 8.8, FRONT + 4.27, 12 * k, street); wild(1.4, 8.6, -9.73, 40 * k, yard); wild(9.5, 14.6, SETBACK + 0.27, 38 * k, market); wild(23.5, 29.2, SETBACK + 0.27, 38 * k, market) }
  if (season === 'spring') {
    street.push(...strewn({ x0: -8.8, x1: -4.2, z0: FRONT + 0.2, z1: FRONT + 4.2 }, 260, 0.024, PETALS, 3, 1.5), ...strewn({ x0: -4, x1: 8.8, z0: FRONT + 0.3, z1: FRONT + 4.3 }, 150, 0.024, PETALS, 9, 1.5))
    yard.push(...strewn({ x0: 4, x1: 8.8, z0: -9.7, z1: -4.4 }, 260, 0.024, PETALS, 5, 1.5))
    market.push(...strewn({ x0: 9.4, x1: 29, z0: SETBACK + 0.2, z1: FRONT + 4.3 }, 420, 0.024, PETALS, 7, 1.5))
  }
  if (season === 'autumn') {
    const heap = ([x0, z0]: Point, [x1, z1]: Point, wide: number, high: number, i: number): Sown[] => Array.from({ length: some(Math.round(Math.hypot(x1 - x0, z1 - z0) * 170)) }, (_, k): Sown => { const t = even(k + i), off = (even(k, 0.755) - 0.5) * wide * 1.25, flat = Math.abs(z0 - z1) < 0.01, up = high * Math.max(0, 1 - ((off * 2) / wide) ** 2) * Math.min(1, Math.min(t, 1 - t) * 8) * (0.3 + 0.7 * even(k, 0.43)); return ['leaf', put(x0 + (x1 - x0) * t + (flat ? 0 : off), 0.012 + up, z0 + (z1 - z0) * t + (flat ? off : 0), Math.sin(k * 3) * 0.6, k * 2.1, Math.cos(k * 1.7) * 0.6, 0.055 + even(k, 0.37) * 0.035), tone(FALLEN[k % 6], 2 * (0.4 + 0.75 * even(k, 0.43)))] })
    street.push(...heap([-8.7, FRONT + 4.2], [-3.6, FRONT + 4.2], 0.55, 0.1, 0), ...heap([6.1, FRONT + 4.22], [8.9, FRONT + 4.22], 0.42, 0.09, 1), ...heap([-5.7, FRONT + 0.32], [-3.2, FRONT + 0.32], 0.4, 0.09, 2), ...heap([-0.8, FRONT + 0.3], [0.7, FRONT + 0.3], 0.34, 0.08, 3))
    street.push(...strewn({ x0: -8.8, x1: 8.8, z0: FRONT + 0.25, z1: FRONT + 4.3 }, 700, 0.055, FALLEN, 3), ...strewn({ x0: -20, x1: 34, z0: FRONT + 4.8, z1: FRONT + 7.5 }, 900, 0.06, FALLEN, 11))
    yard.push(...strewn({ x0: 1.3, x1: 8.8, z0: -9.7, z1: -4.3 }, 520, 0.055, FALLEN, 5), ...heap([2.6, -9.62], [6.2, -9.62], 0.42, 0.09, 1), ...heap([8.74, -8.2], [8.74, -6.2], 0.35, 0.09, 2))
    market.push(...strewn({ x0: 9.4, x1: 29.2, z0: SETBACK + 0.2, z1: FRONT + 4.3 }, 900, 0.055, FALLEN, 7).filter(([, m]) => !(m.elements[12] > 14.8 && m.elements[12] < 23.2 && m.elements[14] < FRONT + 0.2)), ...heap([9.5, SETBACK + 0.34], [14.6, SETBACK + 0.34], 0.5, 0.1, 0), ...heap([23.5, SETBACK + 0.34], [29.2, SETBACK + 0.34], 0.5, 0.1, 1), ...heap([16.4, FRONT + 4.22], [23, FRONT + 4.22], 0.35, 0.08, 2))
  }
  return { street, yard, market }
}

/** Everything a season adds, by the place it is seen from. Nothing of it is solid: it lies flat, stands against a wall or grows beyond the fences. */
export function dressed(season: SeasonId, rough = false): Record<Where, BufferGeometry> {
  detail.rough = rough
  try { return made(season) } finally { detail.rough = false }
}
function made(season: SeasonId): Record<Where, BufferGeometry> {
  const street = season === 'winter' ? iced() : [], yard: Part[] = [], market: Part[] = []
  if (season === 'spring' || season === 'summer') street.push(...POTS[season].flatMap(([x, r]) => pot(x, r)))
  if (season === 'autumn') {
    street.push(pumpkin(2.25, 0, FRONT + 0.27, 0.17, 0), pumpkin(2.63, 0, FRONT + 0.32, 0.13, 1), pumpkin(2.93, 0, FRONT + 0.32, 0.1, 2), pumpkin(4.3, 0.47, FRONT + 0.31, 0.12, 3), pumpkin(-0.62, 0, FRONT + 0.28, 0.16, 4), sheaf(5.5, FRONT + 0.25), sheaf(5.86, FRONT + 0.25, 0.88))
    market.push(pumpkin(14.5, 0, FRONT - 0.5, 0.21, 1), pumpkin(14.15, 0, FRONT - 0.75, 0.14, 2), pumpkin(23.55, 0, FRONT - 0.35, 0.18, 0), sheaf(14.6, FRONT - 1), sheaf(23.5, FRONT - 0.85))
  }
  if (season === 'winter') {
    const bank = (list: Part[], a: Point, b: Point, wide: number, high: number, i = 0) => { list.push(snow(ridge(a, b, wide, high, 0.002, i), i % 2 ? SNOW2 : SNOW)) }
    const patch = (list: Part[], x: number, z: number, rx: number, rz: number) => { list.push([drift(rx, rz, x + z), SNOW2, [x, 0, z], [0, x * 2, 0], 0, 0, 'snow']) }
    street.push(...capped(FENCES.filter(r => r.z0 > FRONT - 1)))
    yard.push(...capped(FENCES.filter(r => r.z0 <= FRONT - 1)))
    // The end wall of the market. Snow finds little hold on split pales, but for their rails.
    market.push(snow(ridge([29.5, 4.9], [29.5, FRONT + 4.3], 0.42, 0.12, 1.57, 3)))
    // Banks along the walls, with the way to the door kept clear.
    bank(street, [-8.8, FRONT + 0.32], [-3.1, FRONT + 0.32], 0.62, 0.16, 1); bank(street, [-0.9, FRONT + 0.3], [EAST - 0.1, FRONT + 0.3], 0.56, 0.13, 2); bank(street, [-8.7, FRONT + 4.2], [0.9, FRONT + 4.2], 0.62, 0.13, 3); bank(street, [5.9, FRONT + 4.2], [15, FRONT + 4.2], 0.62, 0.13, 4)
    bank(street, [-24, FRONT + 4.95], [30, FRONT + 4.95], 0.6, 0.1, 5); bank(street, [-24, FRONT + 7.3], [30, FRONT + 7.3], 0.7, 0.12, 6)
    for (const [x, z, a, b] of [[-6.4, 9.2, 1.3, 0.6], [2.6, 8.6, 1.1, 0.5], [6.9, 9.9, 1.2, 0.7], [-0.6, 10.6, 0.9, 0.35], [-4, 10.3, 0.7, 0.4], [5.1, 8.5, 0.6, 0.3]]) patch(street, x, z, a, b)
    // The eaves of the shop, clear of the board over the door.
    street.push(snow(ridge([-6.5, FRONT + 0.12], [9.5, FRONT + 0.12], 0.42, 0.13, 3.19, 2)), ...icicles(-6.4, -3.3, 3.12, FRONT + 0.22), ...icicles(-0.7, 9.4, 3.12, FRONT + 0.22))
    street.push(snow(ridge([3.3, FRONT + 0.31], [4.7, FRONT + 0.31], 0.26, 0.05, 0.47, 1)), snow(ridge([6.4, FRONT + 0.37], [7.2, FRONT + 0.35], 0.2, 0.05, 0.42, 2)))
    for (const x of [-6.2, 6.4]) street.push([oval(0.24, 0.035, 0.05, 8), SNOW, [x, 2.65, FRONT + 4.95], undefined, 0, 0, 'snow'])
    for (const [x, z] of BARRELS) if (z < -5 && x > 1) yard.push([oval(0.25, 0.07, 0.25, 10), SNOW, [x, 0.77, z], undefined, 0, 0, 'snow']); else if (z > FRONT) street.push([oval(0.25, 0.07, 0.25, 10), SNOW, [x, 0.77, z], undefined, 0, 0, 'snow'])
    bank(yard, [1.3, -9.72], [8.7, -9.72], 0.6, 0.15, 1); bank(yard, [8.72, -9.6], [8.72, -5.9], 0.55, 0.14, 2); bank(yard, [1.32, -9.6], [1.32, -7.5], 0.45, 0.12, 3); bank(yard, [2.1, -4.32], [5.6, -4.32], 0.45, 0.12, 4)
    for (const [x, z, a, b] of [[4.6, -8.9, 2.6, 0.75], [7.6, -7.4, 1, 1.5], [2.6, -7.9, 0.9, 0.6], [3.7, -6.3, 1.3, 0.5], [6.9, -5.4, 0.8, 0.45]]) patch(yard, x, z, a, b)
    for (const i of [-1, 1]) yard.push([box(0.86, 0.035, 0.46), SNOW, [1.58, 0.85, -4.5 + i * 0.18], [i * 0.62, 0, 0], 0, 0, 'snow'])
    bank(market, [9.4, SETBACK + 0.36], [14.8, SETBACK + 0.36], 0.7, 0.18, 1); bank(market, [23.2, SETBACK + 0.36], [29.2, SETBACK + 0.36], 0.7, 0.18, 2); bank(market, [15.6, FRONT + 4.2], [29.2, FRONT + 4.2], 0.55, 0.12, 3); bank(market, [29.2, SETBACK + 0.4], [29.2, FRONT + 4.3], 0.55, 0.14, 4)
    for (const [x, z, a, b] of [[11.6, 6.6, 1.2, 0.6], [14, 8.7, 0.9, 0.4], [19.6, 8.9, 1.4, 0.5], [25.6, 7, 1.3, 0.6], [27.6, 8.4, 0.9, 0.5]]) patch(market, x, z, a, b)
    const { x0, x1 } = RIVAL_SHOP
    market.push(...icicles(x0 - 0.1, x1 + 0.1, 3.52, FRONT + 0.66))
    for (const [x, z] of STALL_SPOTS) market.push([box(2.46, 0.05, 1.42), SNOW, [x, 2.4, z + 0.12], [-0.24, 0, 0], 0, 0, 'snow'], ...icicles(x - 1.1, x + 1.1, 2.06, z - 0.62, 0.24))
  }
  const joined = (l: Part[]) => build(l.length ? l : [[box(0.01, 0.01, 0.01), SNOW, [0, -1, 0]]])
  return { street: joined(street), yard: joined(yard), market: joined(market) }
}

/** What is in the air, for a fast and for a slow computer. */
const AIR: Record<SeasonId, { many: number; few: number; size: number; colours: [number, number, number][]; fall: number; glows?: boolean }> = {
  spring: { many: 170, few: 16, size: 0.075, colours: [[0.78, 0.5, 0.58], [0.85, 0.68, 0.72]], fall: 0.38 },
  summer: { many: 60, few: 0, size: 0.12, colours: [[1, 0.9, 0.35], [0.8, 1, 0.4]], fall: 0, glows: true },
  autumn: { many: 110, few: 16, size: 0.13, colours: [[0.62, 0.24, 0.07], [0.7, 0.4, 0.1], [0.42, 0.14, 0.06]], fall: 0.55 },
  winter: { many: 420, few: 70, size: 0.06, colours: [[0.72, 0.8, 0.95], [0.6, 0.68, 0.85]], fall: 0.75 },
}
const MOST = 420, AROUND = 17, HIGH = 6.5
/** Under these roofs nothing drifts. */
const ROOFS: Rect[] = [FLOOR, STOREROOM, WORKSHOP, RIVAL_SHOP].map(r => ({ x0: r.x0 - 0.35, x1: r.x1 + 0.35, z0: r.z0 - 0.35, z1: r.z1 + 0.35 }))
export const sheltered = (x: number, z: number) => z > FRONT + 7.2 || ROOFS.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)
function dot(kind: 'soft' | 'leaf'): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = 32
  if (kind === 'soft') { const f = g.createRadialGradient(16, 16, 0, 16, 16, 16); f.addColorStop(0, '#fff'); f.addColorStop(0.35, 'rgba(255,255,255,.8)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 32, 32) }
  else { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(5, 27); g.quadraticCurveTo(4, 8, 27, 5); g.quadraticCurveTo(25, 25, 5, 27); g.fill() }
  return new CanvasTexture(c)
}

/** The time of year outdoors. It follows the day, and is no part of the rules. */
export class SeasonView {
  readonly root = new Group()
  season: SeasonId | null = null
  private readonly parts: Record<Where, Mesh>
  private readonly air: Points<BufferGeometry, PointsMaterial>
  private readonly dots = { soft: dot('soft'), leaf: dot('leaf') }
  private readonly loose: Record<Where, Group> = { street: new Group(), yard: new Group(), market: new Group() }
  private rich = true
  private time = 0

  constructor(material: MeshStandardMaterial, private readonly tint: (t: Tint) => void) {
    const mesh = () => { const m = new Mesh(build([[box(0.01, 0.01, 0.01), SNOW, [0, -1, 0]]]), material); m.castShadow = m.receiveShadow = true; this.root.add(m); return m }
    this.parts = { street: mesh(), yard: mesh(), market: mesh() }
    this.air = new Points(new Shape().setAttribute('position', new Float32BufferAttribute(new Float32Array(MOST * 3), 3)).setAttribute('color', new Float32BufferAttribute(new Float32Array(MOST * 4), 4)), new PointsMaterial({ map: this.dots.soft, size: 0.06, transparent: true, depthWrite: false, vertexColors: true }))
    this.air.frustumCulled = false
    this.root.add(this.air, ...Object.values(this.loose))
  }

  quality(rich: boolean): void { this.rich = rich; lavish(rich) }
  /** Shapes are built more roughly on low graphics. */
  restock(): void { const now = this.season; this.season = null; if (now) this.show(now) }

  show(season: SeasonId): void {
    if (season === this.season) return
    this.season = season
    const made = dressed(season, !this.rich)
    for (const k of ['street', 'yard', 'market'] as const) { this.parts[k].geometry.dispose(); this.parts[k].geometry = made[k] }
    this.sow(season)
    dress(season)
    this.tint(TINTS[season])
    const { size, colours } = AIR[season], m = this.air.material, c = this.air.geometry.getAttribute('color')
    m.map = this.dots[season === 'spring' || season === 'autumn' ? 'leaf' : 'soft']
    m.size = size
    for (let i = 0; i < MOST; i++) c.setXYZW(i, ...colours[i % colours.length], 0.9)
    c.needsUpdate = true
  }

  /** Leaves, petals and flowers: each shape is one draw, however many lie about. */
  private sow(season: SeasonId): void {
    detail.rough = !this.rich
    const all = sown(season)
    detail.rough = false
    for (const k of ['street', 'yard', 'market'] as const) {
      for (const o of this.loose[k].children) if (o instanceof InstancedMesh) { o.geometry.dispose(); o.dispose() }
      this.loose[k].clear()
      const by = new Map<string, Sown[]>()
      for (const q of all[k]) { const l = by.get(q[0]); if (l) l.push(q); else by.set(q[0], [q]) }
      for (const [node, list] of by) {
        const m = new InstancedMesh(raw('trees', 'leaves_' + node), litter, list.length)
        list.forEach(([, at, c], i) => { m.setMatrixAt(i, at); m.setColorAt(i, c) })
        m.computeBoundingSphere(); m.receiveShadow = true
        this.loose[k].add(m)
      }
    }
  }

  update(dt: number, [x, z]: Point, eye: { x: number; z: number }): void {
    if (!this.season) return
    const out = z > FRONT || x > EAST + 0.2, yard = !out && z < 0.5, indoors = !out && z > -4 && x > -6, outdoors = out || (z < -4 && x > 1)
    this.parts.street.visible = this.loose.street.visible = out || indoors
    this.parts.yard.visible = this.loose.yard.visible = yard
    this.parts.market.visible = this.loose.market.visible = out
    within(out || indoors, yard, out)
    const { many, few, fall, glows } = AIR[this.season], n = this.rich ? many : few
    // Through the door and from the storeroom some of it is seen too, but not on a slow computer.
    this.air.visible = n > 0 && (outdoors || (this.rich && (indoors || yard)))
    if (!this.air.visible) return
    this.time += dt
    this.air.geometry.setDrawRange(0, n)
    const p = this.air.geometry.getAttribute('position'), c = this.air.geometry.getAttribute('color'), t = this.time
    // From indoors it is looked at through the front door or the door to the yard.
    const mx = outdoors ? eye.x : z < -4 ? 5 : -2, mz = outdoors ? eye.z : z < -4 ? -7 : FRONT + 4, reach = this.rich ? AROUND : 9
    const into = (v: number, mid: number) => mid - reach / 2 + ((((v - mid + reach / 2) % reach) + reach) % reach)
    for (let i = 0; i < n; i++) {
      const a = even(i + 1) * reach * 3, b = even(i + 1, 0.7548) * reach * 3, pace = 0.75 + even(i, 0.43) * 0.5
      const px = into(a + (glows ? Math.sin(t * 0.31 * pace + i) * 1.4 : t * 0.22 * pace + Math.sin(t * 0.8 * pace + i * 2.1) * (fall > 0.6 ? 0.25 : 0.45)), mx), pz = into(b + (glows ? Math.cos(t * 0.23 * pace + i * 1.7) * 1.4 : Math.cos(t * 0.6 * pace + i) * 0.3), mz)
      const y = glows ? 0.5 + even(i, 0.29) * 2 + Math.sin(t * 0.7 * pace + i * 3) * 0.3 : HIGH - ((even(i, 0.317) * HIGH + t * fall * pace) % HIGH)
      p.setXYZ(i, px, sheltered(px, pz) ? -50 : y, pz)
      if (glows) c.setW(i, Math.max(0, Math.sin(t * 1.1 * pace + i * 2.7)) ** 2)
    }
    p.needsUpdate = true
    if (glows) c.needsUpdate = true
  }
}
