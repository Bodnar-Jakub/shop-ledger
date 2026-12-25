import { type BufferGeometry, CanvasTexture, Float32BufferAttribute, BufferGeometry as Shape, Group, IcosahedronGeometry, Mesh, type MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial } from 'three'
import { BARRELS, EAST, FENCES, FLOOR, FRONT, MARKET_FENCES, type Point, type Rect, RIVAL_SHOP, SETBACK, STALL_SPOTS, STOREROOM, WORKSHOP } from '../sim/layout'
import type { SeasonId } from '../sim/seasons'
import { ball, box, build, cone, detail, oval, type Part, tube } from './models'
import { shade, sheet } from './rig'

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
/** A soft ridge along a line: snow or leaves that the wind has left. It thins out towards both ends. */
function ridge([x0, z0]: Point, [x1, z1]: Point, wide: number, high: number, y = 0, seed = 0): BufferGeometry {
  const long = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(long / 0.7)), [lx, lz] = [(x1 - x0) / long, (z1 - z0) / long]
  return sheet(n + 1, 5, false, (r, c) => {
    const t = r / n, a = c / 2 - 1, end = Math.min(1, (0.35 + Math.min(t, 1 - t) * n)), lump = 0.78 + 0.22 * Math.sin(r * 2.3 + seed * 1.7), w = (wide / 2) * a * (0.8 + 0.2 * Math.sin(r * 1.7 + c * 2 + seed)) * Math.min(1, end * 1.2)
    return [x0 + lx * long * t - lz * w, y + high * lump * end * (1 - a * a), z0 + lz * long * t + lx * w]
  })
}
/** A patch of thin snow with a ragged edge. */
const drift = (rx: number, rz: number, seed: number) => sheet(4, 40, true, (r, c) => {
  const a = (c / 40) * Math.PI * 2, k = (3 - r) / 3, ragged = 1 + k * k * (0.16 * Math.sin(a * 2 + seed) + 0.11 * Math.sin(a * 3 + seed * 2) + 0.05 * Math.sin(a * 7 + seed * 3))
  return [Math.cos(a) * rx * k * ragged, 0.02 * (1 - k * k), Math.sin(a) * -rz * k * ragged]
})
/** A flat leaf or petal, lying or hanging. */
const leaf = (r: number) => new PlaneGeometry(r * 1.42, r * 1.42).rotateZ(Math.PI / 4).scale(0.62, 1, 1)
/** How many of something small there are: half on low graphics. */
const some = (n: number) => (detail.rough ? Math.ceil(n / 2) : n)
/** Leaves strewn over a patch of ground, most of them along its edges. */
const strewn = (r: Rect, n: number, size: number, colours: string[], seed: number, rim = true): Part[] => Array.from({ length: some(n) }, (_, i): Part => {
  const u = even(i + seed, 0.7548), v = even(i + seed, 0.5698), pull = (t: number) => (rim ? 0.5 + Math.sign(t - 0.5) * Math.abs((t - 0.5) * 2) ** 0.55 / 2 : t)
  return [leaf(size * (0.75 + even(i, 0.37) * 0.6)), colours[i % colours.length], [r.x0 + (r.x1 - r.x0) * u, 0.014 + even(i, 0.29) * 0.014, r.z0 + (r.z1 - r.z0) * pull(v)], [-Math.PI / 2 + Math.sin(i) * 0.13, 0, i * 2.4]]
})
const FALLEN = ['#7d3a16', '#94561c', '#5f2413', '#8a6a28', '#70301a', '#573a1c'], PETALS = ['#d9a9b8', '#e6cdd2', '#c98ea2'], GREENS = ['#33502c', '#3f5f33', '#2b4527'], FRESH = ['#4f7a35', '#5f8c3e', '#41692f'], DRY = ['#6b5730', '#5d4826', '#7a6236']

/** Broad trees among the pines, whose crowns tell the time of year. */
const TREES: { at: Point; h: number; where: Where }[] = [
  { at: [-7.6, 4.9], h: 5.6, where: 'street' }, { at: [-10.9, 12.9], h: 4.8, where: 'street' }, { at: [10.7, -6.4], h: 5, where: 'yard' }, { at: [4.4, -11.6], h: 4.6, where: 'yard' }, { at: [12.2, 3.7], h: 5, where: 'market' }, { at: [26.4, 3.8], h: 5.4, where: 'market' },
]
/** A ragged ball of leaves, darker underneath. */
function clump(r: number, seed: number): BufferGeometry {
  const g = new IcosahedronGeometry(r, 1), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r, k = 0.92 + 0.2 * Math.sin(x * 5.1 + seed) * Math.sin(y * 6.3 + seed * 2) + 0.12 * Math.sin(z * 9 + seed); p.setXYZ(i, x * r * k, y * r * k * 0.85, z * r * k) }
  g.computeVertexNormals()
  return shade(g, (_, y) => 0.72 + 0.28 * (y / r))
}
function tree({ at: [x, z], h }: (typeof TREES)[number], season: SeasonId, k: number): Part[] {
  const bark = season === 'winter' ? '#33291f' : '#3a2a1c', out: Part[] = [[tube(0.09, 0.19, h * 0.56, 7), bark, [x, h * 0.28, z]]], tips: [number, number, number, number][] = []
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + k, lean = i === 0 ? 0.1 : 0.55 + (i % 3) * 0.18, long = h * (i === 0 ? 0.42 : 0.34 - (i % 3) * 0.03), from = h * (0.4 + (i % 4) * 0.045), dx = Math.sin(a) * Math.sin(lean), dz = Math.cos(a) * Math.sin(lean), dy = Math.cos(lean)
    // Upright first, then leaning over towards its own side.
    out.push([tube(0.02, 0.06, long, 5).rotateX(lean).rotateY(a), bark, [x + (dx * long) / 2, from + (dy * long) / 2, z + (dz * long) / 2]])
    tips.push([x + dx * long, from + dy * long, z + dz * long, h * (0.17 - (i % 3) * 0.02)])
    if (season === 'winter') {
      out.push([tube(0.035, 0.05, long * 0.8, 4).rotateX(lean).rotateY(a), SNOW, [x + dx * long * 0.55, from + dy * long * 0.55 + 0.045, z + dz * long * 0.55]])
      for (const s of [-1, 1]) out.push([tube(0.008, 0.024, long * 0.55, 4).rotateX(lean + 0.25).rotateY(a + s * 0.75), bark, [x + dx * long * 0.75 + Math.sin(a + s * 0.75) * long * 0.16, from + dy * long * 0.75 + long * 0.16, z + dz * long * 0.75 + Math.cos(a + s * 0.75) * long * 0.16]])
    }
  }
  if (season === 'winter') return out
  const colours = { spring: ['#b98496', '#cda5b0', '#a06c80', '#dcc0c6'], summer: ['#233c25', '#2b4a2c', '#1d331f', '#38592f'], autumn: ['#7d3a16', '#94561c', '#652812', '#a8702a'] }[season]
  tips.push([x, h * 0.78, z, h * 0.17])
  tips.flatMap(([tx, ty, tz, r], i) => [[tx, ty, tz, r * 0.85], [tx + Math.sin(i * 2.1) * r * 0.75, ty - r * 0.35, tz + Math.cos(i * 2.1) * r * 0.75, r * 0.62]]).forEach(([tx, ty, tz, r], i) => {
    out.push([clump(r, i), colours[i % 3], [tx, ty, tz]])
    // Leaves all over it, so that it never reads as a ball.
    const leaves = detail.rough ? 12 : 30
    for (let n = 0; n < leaves; n++) { const a = n * 2.4 + i, u = 1 - (2 * (n + 0.5)) / leaves, s = Math.sqrt(1 - u * u) * r * 1.08; out.push([leaf(0.11 + even(n, 0.37) * 0.08), colours[(i + n) % 4], [tx + Math.sin(a) * s, ty + u * r, tz + Math.cos(a) * s], [Math.sin(n * 1.3) * 0.9 - u * 0.8, a + Math.sin(n) * 0.7, n]]) }
  })
  return out
}
const pineSnow = ([x, z, h]: (typeof PINES)[number]): Part[] => [0, 1, 2, 3].map((i): Part => { const r = h * (0.25 - i * 0.05), long = h * 0.36; return [cone(r * 0.72, long * 0.68, 8).rotateY(x + i * 0.5), i % 2 ? SNOW : SNOW2, [x, h * (0.36 + i * 0.18) + long * 0.185, z]] })
/** Snow on top of a fence or a wall. */
const capped = (all: Rect[]): Part[] => all.map((r, i): Part => {
  const low = r.z0 > FRONT + 3, wide = r.x1 - r.x0 > r.z1 - r.z0, x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2, thick = wide ? r.z1 - r.z0 : r.x1 - r.x0
  return [ridge(wide ? [r.x0, z] : [x, r.z0], wide ? [r.x1, z] : [x, r.z1], thick + 0.2, low ? 0.075 : 0.13, low ? 0.565 : 1.56, i), SNOW, [0, 0, 0]]
})
const icicles = (x0: number, x1: number, y: number, z: number, gap = 0.31): Part[] => Array.from({ length: Math.floor((x1 - x0) / gap) }, (_, i): Part => { const long = 0.08 + even(i, 0.73) ** 2 * 0.3; return [cone(0.02 + long * 0.035, long, 5), ICE, [x0 + (i + even(i, 0.41)) * gap, y - long / 2, z], [Math.PI, 0, 0], 0.05] })
/** A few blades of grass from one root. */
const tuft = (x: number, z: number, i: number, high: number, colours: string[]): Part[] => Array.from({ length: 4 }, (_, k): Part => { const a = i + k * 1.7, lean = 0.12 + even(i + k) * 0.3, long = high * (0.7 + even(i * 4 + k, 0.37) * 0.6); return [cone(0.022, long, 3).translate(0, long / 2, 0).rotateX(lean).rotateY(a), colours[(i + k) % 3], [x + Math.sin(a) * 0.02, 0, z + Math.cos(a) * 0.02]] })
const pumpkin = (x: number, y: number, z: number, r: number, i: number): Part[] => [...[0, 1, 2, 3, 4].map((k): Part => [oval(r * 0.56, r * 0.72, r * 0.56, 8), ['#b8601c', '#c46d22', '#a85418'][(i + k) % 3], [x + Math.cos(k * 1.257 + i) * r * 0.48, y + r * 0.7, z + Math.sin(k * 1.257 + i) * r * 0.48]]), [tube(0.012, 0.022, r * 0.5, 5), '#4b5a2c', [x, y + r * 1.5, z], [0.3, i, 0.2]]]
/** Corn bound with a cord, leaning on a wall behind it. */
const sheaf = (x: number, z: number, tall = 1): Part[] => [
  ...Array.from({ length: 30 }, (_, i): Part[] => { const a = i * 2.4, r = 0.082 * Math.sqrt((i + 1) / 30), dx = Math.cos(a) * r, dz = Math.sin(a) * r; return [[tube(0.014, 0.012, 1 * tall, 4), ['#b3954a', '#a3843c', '#c2a558'][i % 3], [x + dx, 0.5 * tall, z + dz], [dz * 1.9, 0, -dx * 1.9]], [oval(0.026, 0.085, 0.026, 5), '#c9a552', [x + dx * 1.9, (0.98 + even(i) * 0.1) * tall, z + dz * 1.9], [dz * 3, 0, -dx * 3]]] }).flat(),
  [tube(0.1, 0.1, 0.06, 9), '#6e2a22', [x, 0.52 * tall, z]],
]

/** The three boxes under the shop windows. */
function boxes(season: SeasonId): Part[] {
  const bloom = [['#c9543f', '#e0a23c'], ['#8f6fc0', '#d9d0c0'], ['#d07a96', '#c9543f']], young = [['#e6c84f', '#e8dcc8'], ['#d98aa6', '#e8dcc8'], ['#8f7fd0', '#e6c84f']], full = season === 'spring'
  return [1.2, 4, 6.8].flatMap((x, w): Part[] => {
    if (season === 'winter') return [[ridge([x - 0.72, FRONT + 0.3], [x + 0.72, FRONT + 0.3], 0.3, 0.09, 1.225, w), SNOW, [0, 0, 0]], [ridge([x - 0.86, FRONT + 0.28], [x + 0.86, FRONT + 0.28], 0.2, 0.05, 1.385, w + 3), SNOW2, [0, 0, 0]], ...icicles(x - 0.68, x + 0.68, 1.04, FRONT + 0.4, 0.17).map(([g, c, at, turn, own]): Part => [g.scale(0.7, 0.45, 0.7), c, [at[0], 1.03 - 0.03, at[2]], turn, own])]
    const greens = season === 'autumn' ? DRY : full ? FRESH : GREENS, n = full ? 22 : 15
    return [
      ...Array.from({ length: n }, (_, i): Part[] => {
        const at = x - 0.6 + (i * 1.204) / (n - 1), up = 0.08 + ((i * 7) % 5) * 0.022 + (full ? 0.03 : 0), z = FRONT + 0.27 + ((i * 3) % 4) * 0.03
        return [[oval(0.055, season === 'autumn' ? 0.05 : 0.075, 0.05, 7), greens[i % 3], [at, 1.24, z]], ...(season === 'autumn' ? (i % 3 ? [] : [[oval(0.026, 0.02, 0.026, 6), '#7a4a34', [at, 1.2 + up, z + 0.03]]]) : [[ball(full ? 0.04 : 0.034, 7), (full ? young : bloom)[w][i % 2], [at, 1.24 + up, z + 0.02]]]) as Part[]]
      }).flat(),
      // Some of it hangs over the edge.
      ...Array.from({ length: season === 'autumn' ? 11 : full ? 30 : 22 }, (_, i): Part => [oval(0.028, 0.036, 0.014, 6), greens[i % 3], [x - 0.62 + even(i) * 1.24, 1.2 - even(i, 0.377) ** 2 * (full ? 0.3 : 0.24), FRONT + 0.42], [0, 0, i]]),
    ]
  })
}

/** Everything a season adds, by the place it is seen from. Nothing of it is solid: it lies flat, stands against a wall or grows beyond the fences. */
export function dressed(season: SeasonId, rough = false): Record<Where, BufferGeometry> {
  detail.rough = rough
  try { return made(season) } finally { detail.rough = false }
}
function made(season: SeasonId): Record<Where, BufferGeometry> {
  const street = boxes(season), yard: Part[] = [], market: Part[] = [], to = { street, yard, market }
  TREES.forEach((t, i) => to[t.where].push(...tree(t, season, i * 1.3)))
  const wild = season === 'autumn' ? DRY : season === 'spring' ? FRESH : ['#33482a', '#3c5230', '#2a3d24'], near = (a: number, z: number, i: number): [number, number] => [a + Math.sin(i * 3.1) * 0.1, z]
  // The step before the storeroom stays bare.
  const doorway = (x: number, z: number) => x < 2 && z > -7.4 && z < -5.5
  if (season !== 'winter') for (let i = 0; i < (season === 'spring' ? 54 : 26); i++) { const [x, z] = near([1.3, 8.7][i % 2], -9.4 + even(i) * 5, i); if (!doorway(x, z)) yard.push(...tuft(x, z, i, 0.24, wild)) }
  // Along the walls of the street something green finds its way between the stones.
  if (season === 'spring' || season === 'summer') for (let i = 0; i < (season === 'spring' ? 46 : 16); i++) { const x = -8.6 + even(i) * 17; street.push(...tuft(x, i % 3 ? FRONT + 4.27 : x > -3.1 && x < -0.9 ? FRONT + 4.27 : FRONT + 0.22, i, 0.15, wild)) }
  if (season === 'spring') {
    for (let i = 0; i < 26; i++) { const [x, z] = near([1.32, 8.66][i % 2], -9.3 + even(i, 0.71) * 4.9, i); if (!doorway(x, z)) yard.push([ball(0.028, 5), ['#e6c84f', '#e8dcc8', '#d98aa6'][i % 3], [x + 0.04, 0.2 + even(i, 0.3) * 0.06, z]]) }
    street.push(...strewn({ x0: -8.8, x1: -4.6, z0: FRONT + 0.2, z1: FRONT + 3.2 }, 70, 0.035, PETALS, 3), ...strewn({ x0: -4, x1: 8.8, z0: FRONT + 0.3, z1: FRONT + 4.3 }, 60, 0.035, PETALS, 9))
    yard.push(...strewn({ x0: 6, x1: 8.8, z0: -9.3, z1: -4.4 }, 70, 0.035, PETALS, 5))
    market.push(...strewn({ x0: 9.4, x1: 29, z0: SETBACK + 0.2, z1: FRONT + 4.3 }, 90, 0.035, PETALS, 7))
  }
  if (season === 'autumn') {
    const heap = (a: Point, b: Point, wide: number, high: number, i: number): Part[] => [[ridge(a, b, wide, high, 0.004, i), ['#40240f', '#472a12', '#3a1e0e'][i % 3], [0, 0, 0]], ...Array.from({ length: some(Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * 60)) }, (_, k): Part => { const t = even(k + i), off = (even(k, 0.755) - 0.5) * wide * 1.15, flat = Math.abs(a[1] - b[1]) < 0.01, up = high * Math.max(0, 1 - (off * 2 / wide) ** 2) * 0.9 * Math.min(1, Math.min(t, 1 - t) * 8); return [leaf(0.05 + even(k, 0.37) * 0.025), FALLEN[k % 6], [a[0] + (b[0] - a[0]) * t + (flat ? 0 : off), 0.02 + up, a[1] + (b[1] - a[1]) * t + (flat ? off : 0)], [-Math.PI / 2 + Math.sin(k * 3) * 0.35, 0, k * 2.1]] })]
    street.push(...heap([-8.7, FRONT + 4.2], [-3.6, FRONT + 4.2], 0.5, 0.1, 0), ...heap([6.1, FRONT + 4.22], [8.9, FRONT + 4.22], 0.4, 0.09, 1), ...heap([-5.7, FRONT + 0.32], [-3.2, FRONT + 0.32], 0.4, 0.09, 2), ...heap([-0.8, FRONT + 0.3], [0.7, FRONT + 0.3], 0.34, 0.08, 3))
    street.push(...strewn({ x0: -8.8, x1: 8.8, z0: FRONT + 0.25, z1: FRONT + 4.3 }, 420, 0.046, FALLEN, 3), ...strewn({ x0: -12, x1: 12, z0: FRONT + 4.8, z1: FRONT + 7.3 }, 160, 0.055, FALLEN, 11))
    street.push(...pumpkin(2.25, 0, FRONT + 0.27, 0.16, 0), ...pumpkin(2.63, 0, FRONT + 0.32, 0.13, 1), ...pumpkin(2.93, 0, FRONT + 0.32, 0.1, 2), ...pumpkin(4.3, 0.47, FRONT + 0.31, 0.12, 3), ...pumpkin(-0.62, 0, FRONT + 0.28, 0.15, 4), ...sheaf(5.5, FRONT + 0.25), ...sheaf(5.86, FRONT + 0.25, 0.88))
    yard.push(...strewn({ x0: 1.3, x1: 8.8, z0: -9.7, z1: -4.3 }, 300, 0.046, FALLEN, 5), ...heap([2.6, -9.62], [6.2, -9.62], 0.4, 0.09, 1), ...heap([8.74, -8.2], [8.74, -6.2], 0.35, 0.09, 2))
    market.push(...strewn({ x0: 9.4, x1: 29.2, z0: SETBACK + 0.2, z1: FRONT + 4.3 }, 420, 0.046, FALLEN, 7), ...heap([9.5, SETBACK + 0.34], [14.6, SETBACK + 0.34], 0.5, 0.1, 0), ...heap([23.5, SETBACK + 0.34], [29.2, SETBACK + 0.34], 0.5, 0.1, 1), ...heap([16.4, FRONT + 4.22], [23, FRONT + 4.22], 0.35, 0.08, 2))
    market.push(...pumpkin(14.5, 0, FRONT - 0.5, 0.2, 1), ...pumpkin(14.15, 0, FRONT - 0.75, 0.14, 2), ...pumpkin(23.55, 0, FRONT - 0.35, 0.18, 0), ...sheaf(14.6, FRONT - 1), ...sheaf(23.5, FRONT - 0.85))
  }
  if (season === 'winter') {
    const bank = (list: Part[], a: Point, b: Point, wide: number, high: number, i = 0) => { list.push([ridge(a, b, wide, high, 0.002, i), i % 2 ? SNOW2 : SNOW, [0, 0, 0]]) }
    const patch = (list: Part[], x: number, z: number, rx: number, rz: number) => { list.push([drift(rx, rz, x + z), SNOW2, [x, 0.001, z], [0, x * 2, 0]]) }
    street.push(...capped(FENCES.filter(r => r.z0 > FRONT - 1)))
    yard.push(...capped(FENCES.filter(r => r.z0 <= FRONT - 1)))
    market.push(...capped(MARKET_FENCES))
    for (const p of PINES) (p[0] > 11 && p[1] > -2 ? market : p[1] > 0 ? street : yard).push(...pineSnow(p))
    // Banks along the walls, with the way to the door kept clear.
    bank(street, [-8.8, FRONT + 0.32], [-3.1, FRONT + 0.32], 0.62, 0.16, 1); bank(street, [-0.9, FRONT + 0.3], [EAST - 0.1, FRONT + 0.3], 0.56, 0.13, 2); bank(street, [-8.7, FRONT + 4.2], [0.9, FRONT + 4.2], 0.62, 0.13, 3); bank(street, [5.9, FRONT + 4.2], [15, FRONT + 4.2], 0.62, 0.13, 4)
    bank(street, [-24, FRONT + 4.95], [30, FRONT + 4.95], 0.6, 0.1, 5); bank(street, [-24, FRONT + 7.3], [30, FRONT + 7.3], 0.7, 0.12, 6)
    for (const [x, z, a, b] of [[-6.4, 9.2, 1.3, 0.6], [2.6, 8.6, 1.1, 0.5], [6.9, 9.9, 1.2, 0.7], [-0.6, 10.6, 0.9, 0.35], [-4, 10.3, 0.7, 0.4], [5.1, 8.5, 0.6, 0.3]]) patch(street, x, z, a, b)
    // The eaves of the shop, clear of the board over the door.
    street.push([ridge([-6.5, FRONT + 0.12], [9.5, FRONT + 0.12], 0.42, 0.13, 3.19, 2), SNOW, [0, 0, 0]], ...icicles(-6.4, -3.3, 3.12, FRONT + 0.22), ...icicles(-0.7, 9.4, 3.12, FRONT + 0.22))
    street.push([ridge([3.3, FRONT + 0.31], [4.7, FRONT + 0.31], 0.26, 0.05, 0.47, 1), SNOW, [0, 0, 0]], [ridge([6.4, FRONT + 0.37], [7.2, FRONT + 0.35], 0.26, 0.05, 0.42, 2), SNOW, [0, 0, 0]])
    for (const x of [-6.2, 6.4]) street.push([oval(0.24, 0.035, 0.05, 8), SNOW, [x, 2.65, FRONT + 4.95]])
    for (const [x, z] of BARRELS) if (z < -5 && x > 1) yard.push([oval(0.25, 0.07, 0.25, 10), SNOW, [x, 0.77, z]]); else if (z > FRONT) street.push([oval(0.25, 0.07, 0.25, 10), SNOW, [x, 0.77, z]])
    bank(yard, [1.3, -9.72], [8.7, -9.72], 0.6, 0.15, 1); bank(yard, [8.72, -9.6], [8.72, -5.9], 0.55, 0.14, 2); bank(yard, [1.32, -9.6], [1.32, -7.5], 0.45, 0.12, 3); bank(yard, [2.1, -4.32], [5.6, -4.32], 0.45, 0.12, 4)
    for (const [x, z, a, b] of [[4.6, -8.9, 2.6, 0.75], [7.6, -7.4, 1, 1.5], [2.6, -7.9, 0.9, 0.6], [3.7, -6.3, 1.3, 0.5], [6.9, -5.4, 0.8, 0.45]]) patch(yard, x, z, a, b)
    for (const i of [-1, 1]) yard.push([box(0.86, 0.035, 0.46), SNOW, [1.58, 0.85, -4.5 + i * 0.18], [i * 0.62, 0, 0]])
    bank(market, [9.4, SETBACK + 0.36], [14.8, SETBACK + 0.36], 0.7, 0.18, 1); bank(market, [23.2, SETBACK + 0.36], [29.2, SETBACK + 0.36], 0.7, 0.18, 2); bank(market, [15.6, FRONT + 4.2], [29.2, FRONT + 4.2], 0.55, 0.12, 3); bank(market, [29.2, SETBACK + 0.4], [29.2, FRONT + 4.3], 0.55, 0.14, 4)
    for (const [x, z, a, b] of [[11.6, 6.6, 1.2, 0.6], [14, 8.7, 0.9, 0.4], [19.6, 8.9, 1.4, 0.5], [25.6, 7, 1.3, 0.6], [27.6, 8.4, 0.9, 0.5]]) patch(market, x, z, a, b)
    const { x0, x1 } = RIVAL_SHOP
    market.push([ridge([x0 - 0.5, FRONT + 0.36], [x1 + 0.5, FRONT + 0.36], 0.4, 0.13, 3.64, 5), SNOW, [0, 0, 0]], ...icicles(x0 - 0.4, x1 + 0.4, 3.58, FRONT + 0.44))
    for (const [x, z] of STALL_SPOTS) market.push([box(2.46, 0.05, 1.42), SNOW, [x, 2.4, z + 0.12], [-0.24, 0, 0]], ...icicles(x - 1.1, x + 1.1, 2.06, z - 0.62, 0.24))
  }
  return { street: build(street), yard: build(yard), market: build(market.length ? market : [[box(0.01, 0.01, 0.01), SNOW, [0, -1, 0]]]) }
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
  private rich = true
  private time = 0

  constructor(material: MeshStandardMaterial, private readonly tint: (t: Tint) => void) {
    const mesh = () => { const m = new Mesh(build([[box(0.01, 0.01, 0.01), SNOW, [0, -1, 0]]]), material); m.castShadow = m.receiveShadow = true; this.root.add(m); return m }
    this.parts = { street: mesh(), yard: mesh(), market: mesh() }
    this.air = new Points(new Shape().setAttribute('position', new Float32BufferAttribute(new Float32Array(MOST * 3), 3)).setAttribute('color', new Float32BufferAttribute(new Float32Array(MOST * 4), 4)), new PointsMaterial({ map: this.dots.soft, size: 0.06, transparent: true, depthWrite: false, vertexColors: true }))
    this.air.frustumCulled = false
    this.root.add(this.air)
  }

  quality(rich: boolean): void { this.rich = rich }
  /** Shapes are built more roughly on low graphics. */
  restock(): void { const now = this.season; this.season = null; if (now) this.show(now) }

  show(season: SeasonId): void {
    if (season === this.season) return
    this.season = season
    const made = dressed(season, !this.rich)
    for (const k of ['street', 'yard', 'market'] as const) { this.parts[k].geometry.dispose(); this.parts[k].geometry = made[k] }
    this.tint(TINTS[season])
    const { size, colours } = AIR[season], m = this.air.material, c = this.air.geometry.getAttribute('color')
    m.map = this.dots[season === 'spring' || season === 'autumn' ? 'leaf' : 'soft']
    m.size = size
    for (let i = 0; i < MOST; i++) c.setXYZW(i, ...colours[i % colours.length], 0.9)
    c.needsUpdate = true
  }

  update(dt: number, [x, z]: Point, eye: { x: number; z: number }): void {
    if (!this.season) return
    const out = z > FRONT || x > EAST + 0.2, yard = !out && z < 0.5, indoors = !out && z > -4 && x > -6, outdoors = out || (z < -4 && x > 1)
    this.parts.street.visible = out || indoors
    this.parts.yard.visible = yard
    this.parts.market.visible = out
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
