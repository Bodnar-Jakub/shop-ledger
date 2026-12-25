import { AdditiveBlending, type BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { COUNTER, EAST, FRONT, HATCH, PLINTHS, RACK, REST_SPOTS } from '../sim/layout'
import type { GameState } from '../sim/types'
import { goods } from './items'
import { TITLE } from './lettering'
import { ball, bed, box, build, cone, flame, lantern, type Part, rack, ring, tube, turned } from './models'
import { Person } from './people'
import { glow } from './textures'

const WOOD = '#6b4728', DARK = '#3f2917', PALE = '#8a5f35', IRON = '#3d4046', GOLD = '#d9a441', STONE = '#7f786c', STONE2 = '#6e675c'
/** Inner faces of the walls. */
const IN = { front: FRONT - 0.15, east: EAST - 0.15, west: -5.85, back: -3.85, store: -4.15, north: -8.85, storeEast: 0.85 }
const mid = (a: number, b: number) => (a + b) / 2
const at = (g: BufferGeometry, x: number, y: number, z: number, turn = 0) => g.rotateY(turn).translate(x, y, z)

/** The rack before it is made taller: two boards, and little on them. */
const lowRack = () => build([
  ...[-1.95, 0, 1.95].flatMap((x): Part[] => [-0.34, 0.34].map((z): Part => [box(0.08, 1.02, 0.08), '#5d3d22', [x, 0.51, z]])),
  ...[0.3, 0.98].map((y): Part => [box(4, 0.05, 0.78), WOOD, [0, y, 0]]),
  ...[[-1.4, 0.33, 0.5], [0.6, 0.33, 0.55], [-1.1, 1.01, 0.4]].map(([x, y, q], i): Part => [box(q, q * 0.75, 0.5), ['#8a6a3c', '#6f5a40', '#7a512b'][i], [x, y + q * 0.375, 0]]),
  [ball(0.2, 9), '#a08a63', [1.3, 1.17, 0]],
])
/** A bed with a frame, for goblins who have come up in the world. */
const cot = () => build([
  [box(0.82, 0.1, 0.64), WOOD, [0, 0.14, 0]], [box(0.74, 0.1, 0.56), '#cbb98a', [0, 0.23, 0]], [box(0.48, 0.05, 0.6), '#6e2a2a', [0.13, 0.29, 0]], [box(0.17, 0.08, 0.42), '#ded2b4', [-0.27, 0.31, 0]],
  [box(0.05, 0.56, 0.66), DARK, [-0.4, 0.28, 0]], [box(0.05, 0.36, 0.66), DARK, [0.4, 0.18, 0]],
])
/** Beds on a floor of their own, above the others and held by the wall, so nothing stands in the way below. */
const loft = (cots: boolean): Part[] => [
  [box(4.5, 0.07, 0.74), PALE, [-3.55, 2.2, -4.52]], [box(4.5, 0.13, 0.06), DARK, [-3.55, 2.19, -4.9]],
  ...[-5.6, -4.1, -2.7, -1.45].map((x): Part => [box(0.07, 0.07, 0.86), DARK, [x, 1.93, -4.5], [0.62, 0, 0]]),
  ...[-5.75, -4.65, -3.55, -2.45, -1.35].map((x): Part => [box(0.05, 0.32, 0.05), DARK, [x, 2.38, -4.88]]), [box(4.45, 0.045, 0.05), PALE, [-3.55, 2.54, -4.88]],
  // The ladder, flat on the west wall.
  ...[-4.94, -4.62].map((z): Part => [box(0.05, 2.3, 0.05), PALE, [IN.west + 0.06, 1.15, z]]), ...Array.from({ length: 7 }, (_, i): Part => [box(0.035, 0.035, 0.32), DARK, [IN.west + 0.06, 0.28 + i * 0.3, -4.78]]),
  ...(cots ? [] : [-4.8, -2.6].flatMap((x): Part[] => [[box(0.8, 0.14, 0.52), '#a88c4c', [x, 2.31, -4.5]], [box(0.55, 0.05, 0.46), '#4a5f50', [x + 0.1, 2.4, -4.5]], [ball(0.11, 8), '#d8caa0', [x - 0.3, 2.43, -4.5]]])),
]
/** The hall: a long table on the loft with their supper on it, and banners on the wall below it. */
const feast = (): Part[] => [
  [box(1.5, 0.05, 0.34), PALE, [-3.55, 2.56, -4.52]], ...[-0.6, 0.6].map((x): Part => [box(0.06, 0.32, 0.26), DARK, [-3.55 + x, 2.39, -4.52]]),
  ...[-0.55, -0.2, 0.25, 0.6].flatMap((x, i): Part[] => [[tube(0.045, 0.04, 0.1, 8), ['#7a5229', '#d9a441'][i % 2], [-3.55 + x, 2.63, -4.6 + (i % 2) * 0.12]]]), [ball(0.09, 9), '#a8642c', [-3.52, 2.64, -4.5]], [tube(0.02, 0.02, 0.12, 6), '#e8e2d2', [-3.3, 2.64, -4.44]], [cone(0.014, 0.05, 6), '#ffb347', [-3.3, 2.73, -4.44]],
  ...[-5.2, -3.55, -1.9].flatMap((x, i): Part[] => { const c = ['#7a2424', '#2c5a4a', '#7a2424'][i]; return [
    [box(0.62, 0.035, 0.035), GOLD, [x, 2.13, -4.2]], [box(0.52, 0.42, 0.02), c, [x, 1.92, -4.19]], ...[-1, 1].map((k): Part => [cone(0.15, 0.2, 3).scale(1.7, 1, 0.08), c, [x + k * 0.13, 1.63, -4.19], [Math.PI, 0, 0]]),
    // A goblin's ears and grin.
    [ball(0.09, 10).scale(1, 1, 0.2), GOLD, [x, 1.95, -4.215]], ...[-1, 1].map((k): Part => [cone(0.045, 0.16, 4).scale(1, 1, 0.25), GOLD, [x + k * 0.14, 1.97, -4.215], [0, 0, -k * 1.3]]),
  ] }),
]
/** Dressed stone piers, arches under the ceiling and iron bands, where only rough wall was. */
const vault = (): Part[] => {
  const pier = (x: number, z: number, w: number, d: number): Part[] => [...Array.from({ length: 8 }, (_, i): Part => [box(w, 0.36, d), i % 2 ? STONE : STONE2, [x, 0.2 + i * 0.37, z]]), [box(w + 0.1, 0.14, d + 0.1), STONE, [x, 2.98, z]], [box(w + 0.02, 0.05, d + 0.02), IRON, [x, 0.75, z]], [box(w + 0.02, 0.05, d + 0.02), IRON, [x, 2.24, z]]]
  const arch = (x: number): Part[] => Array.from({ length: 11 }, (_, i): Part => { const a = (Math.PI * (i + 0.5)) / 11; return [box(0.26, 0.24, 0.74), i % 2 ? STONE : STONE2, [x, 2.86 + Math.sin(a) * 0.3, -6.5 - Math.cos(a) * 1.96], [a < Math.PI / 2 ? -0.3 * Math.cos(a) : 0.3 * Math.abs(Math.cos(a)), 0, 0]] })
  return [
    ...pier(-5.72, IN.north + 0.13, 0.26, 0.26), ...pier(-1.16, IN.north + 0.1, 0.24, 0.2), ...pier(0.72, IN.north + 0.13, 0.26, 0.26), ...pier(-1.16, IN.store - 0.08, 0.2, 0.16), ...pier(0.72, IN.store - 0.13, 0.26, 0.26), ...pier(-5.72, IN.store - 0.13, 0.26, 0.26),
    ...arch(-5.72), ...arch(-1.16), ...arch(0.72),
    // An iron grille over the rack, and iron round the door to the yard.
    ...[1.2, 1.9, 2.6].map((y): Part => [box(4.2, 0.05, 0.03), IRON, [-3.44, y, IN.north + 0.02]]), ...Array.from({ length: 8 }, (_, i): Part => [box(0.05, 1.7, 0.03), IRON, [-5.35 + i * 0.545, 1.9, IN.north + 0.03]]),
    ...[-7.3, -5.7].map((z): Part => [box(0.05, 2.3, 0.12), IRON, [IN.storeEast - 0.04, 1.15, z]]), [box(0.05, 0.12, 1.7), IRON, [IN.storeEast - 0.04, 2.36, -6.5]], ...[0.5, 1, 1.5, 2].flatMap((y): Part[] => [-7.3, -5.7].map((z): Part => [ball(0.025, 6), '#8b949b', [IN.storeEast - 0.07, y, z]])),
  ]
}
/** A hopper by the wall with a chute down to the edge of the hatch. */
const chute = (): Part[] => {
  const x = HATCH.x1 + 0.27, z = -8.35
  return [
    ...[[-0.16, -0.3], [0.16, -0.3], [-0.16, 0.16], [0.16, 0.16]].map(([dx, dz]): Part => [box(0.05, 1.15, 0.05), DARK, [x + dx, 0.57, z + dz]]),
    [box(0.44, 0.34, 0.6), WOOD, [x, 1.28, z - 0.07]], [box(0.5, 0.05, 0.66), PALE, [x, 1.46, z - 0.07]], [box(0.36, 0.02, 0.5), '#17100a', [x, 1.49, z - 0.07]], [box(0.46, 0.04, 0.62), IRON, [x, 1.2, z - 0.07]],
    // The slide, with raised sides.
    [box(0.92, 0.04, 0.3), PALE, [x - 0.24, 0.72, z + 0.05], [0, 0, 1.05]], ...[-1, 1].map((i): Part => [box(0.92, 0.12, 0.035), WOOD, [x - 0.27, 0.75, z + 0.05 + i * 0.15], [0, 0, 1.05]]),
    ...[[0, 0], [-0.1, 0.1], [0.09, 0.12]].map(([dx, dz], i): Part => [ball(0.07, 8), ['#a33a2a', '#b98a4e', '#8a9a4a'][i], [x + dx, 1.51, z - 0.1 + dz]]),
  ]
}
/** Beads on wires in a frame, at the end of the counter beyond the ledger. */
const abacus = (): Part[] => {
  const x = mid(COUNTER.x0, COUNTER.x1) + 0.02, z = mid(COUNTER.z0, COUNTER.z1) + 1.42, y = 1.045
  return [
    ...[-0.17, 0.17].map((d): Part => [box(0.035, 0.3, 0.035), PALE, [x, y + 0.15, z + d]]), ...[0.02, 0.3].map((h): Part => [box(0.05, 0.035, 0.4), DARK, [x, y + h, z]]), ...[-0.17, 0.17].map((d): Part => [box(0.18, 0.03, 0.04), DARK, [x, y + 0.012, z + d]]),
    ...[0.075, 0.125, 0.175, 0.225].flatMap((h, r): Part[] => [[box(0.006, 0.006, 0.32), '#8b949b', [x, y + h, z]], ...Array.from({ length: 6 }, (_, i): Part => [ball(0.021, 7), ['#a33a2a', '#d9a441', '#3f7a68', '#d8caa0'][r], [x, y + h, z - 0.135 + i * 0.038 + (i > (r * 2 + 1) % 5 ? 0.055 : 0)]])]),
  ]
}
/** Low stones for golems to stand on, with a rune along the edge. People walk over them, so they stay this flat. */
export const PLINTH_HIGH = 0.08
const PLINTH_IDS = ['golems', 'plinth2', 'plinth3']
/** How high the floor is there, so that golems stand on their stones and step down from them. */
export function plinthAt(owned: readonly string[], x: number, z: number): number {
  const i = PLINTHS.findIndex(([px, pz], n) => owned.includes(PLINTH_IDS[n]) && Math.abs(x - px) < 0.62 && Math.abs(z - pz) < 0.45)
  return i < 0 ? 0 : PLINTH_HIGH * Math.min(1, (0.62 - Math.abs(x - PLINTHS[i][0])) / 0.2, (0.45 - Math.abs(z - PLINTHS[i][1])) / 0.12)
}
const plinth = (): Part[] => [
  [box(0.94, 0.045, 0.86), STONE2, [0, 0.0225, 0]], [box(0.84, 0.035, 0.76), STONE, [0, PLINTH_HIGH - 0.0175, 0]], [ring(0.3, 0.012).rotateX(Math.PI / 2).scale(1, 0.3, 1), '#ffb347', [0, PLINTH_HIGH, 0], undefined, 1.2],
  ...[-0.27, -0.09, 0.09, 0.27].flatMap((z, i): Part[] => [[box(0.008, 0.026, 0.05), '#ffb347', [0.421, 0.062, z], [(i % 2 ? 1 : -1) * 0.5, 0, 0], 1.6]]), ...[-1, 1].flatMap(i => [-1, 1].map((k): Part => [box(0.09, 0.012, 0.09), IRON, [i * 0.36, PLINTH_HIGH, k * 0.32]])),
]
const bell = (): Part[] => {
  const x = IN.west, z = 0.6
  return [
    [box(0.05, 0.46, 0.34), DARK, [x + 0.03, 2.08, z]], [box(0.26, 0.05, 0.05), IRON, [x + 0.14, 2.24, z]], [box(0.26, 0.035, 0.035), IRON, [x + 0.12, 2.12, z], [0, 0, 0.75]],
    [turned([[0.001, 0.29], [0.06, 0.28], [0.095, 0.21], [0.105, 0.1], [0.13, 0.025], [0.138, 0], [0.12, 0]], 18), GOLD, [x + 0.155, 1.93, z]], [ball(0.034, 8), IRON, [x + 0.155, 1.92, z]], [tube(0.01, 0.01, 0.42, 5), '#b9a27a', [x + 0.155, 1.7, z]], [ball(0.028, 7), '#7a2424', [x + 0.155, 1.48, z]],
  ]
}
/** Where the glass cases hang, the way they face and how wide they are. */
const CASES = [{ x: 1.2, z: IN.back, turn: 0, w: 1 }, { x: 5.05, z: IN.back, turn: 0, w: 1.1 }, { x: IN.east, z: -1.75, turn: -Math.PI / 2, w: 1.5 }]
const FINE = [['dragon_scale', 'silver_ring', 'music_box'], ['carved_idol', 'crown_shard', 'spyglass'], ['jade_mask', 'crown_shard', 'music_box', 'dragon_scale']]
const caseOf = (w: number): Part[] => [
  [box(w, 0.86, 0.03), '#1f2e46', [0, 1.75, 0.02]], ...[1.31, 1.74, 2.19].map((y): Part => [box(w, 0.04, 0.2), DARK, [0, y, 0.1]]), ...[-1, 1].map((i): Part => [box(0.045, 0.92, 0.21), DARK, [(i * w) / 2, 1.75, 0.1]]),
  [box(w + 0.12, 0.06, 0.24), PALE, [0, 2.23, 0.11]], ...[1.31, 2.19].map((y): Part => [box(w, 0.018, 0.012), GOLD, [0, y, 0.206]]), ...[-1, 0, 1].map((i): Part => [box(0.014, 0.86, 0.012), GOLD, [(i * w) / 2, 1.75, 0.208]]),
]
/** A square sign on an iron arm, a gold ledger and coins on it, and a lantern at each side. */
/** Gold paint: real gold would glare beside the lamp at the door. */
const DULL = '#a87b30'
const HANGING = { x: -3.75, y: 2.5, z: FRONT + 0.86 }
const hanging = (): Part[] => {
  const { x, y, z } = HANGING
  return [
    [box(0.05, 0.05, 1.5), IRON, [x, y + 0.5, FRONT + 0.87]], [box(0.04, 0.04, 0.72), IRON, [x, y + 0.68, FRONT + 0.42], [0.6, 0, 0]], [box(0.09, 0.5, 0.05), IRON, [x, y + 0.6, FRONT + 0.17]], ...[-0.24, 0.24].map((d): Part => [box(0.015, 0.14, 0.015), IRON, [x, y + 0.42, z + d]]),
    [box(0.07, 0.62, 0.66), '#3a1518', [x, y + 0.04, z]], ...[-0.3, 0.38].map((h): Part => [box(0.09, 0.05, 0.72), DULL, [x, y + h, z]]), ...[-0.34, 0.34].map((d): Part => [box(0.09, 0.66, 0.05), DULL, [x, y + 0.04, z + d]]),
    ...[-1, 1].flatMap((s): Part[] => [
      ...[-1, 1].map((k): Part => [box(0.02, 0.24, 0.19), '#e6d3a5', [x + s * 0.05, y + 0.12, z + k * 0.1], [0, s * k * 0.14, 0]]), [box(0.03, 0.27, 0.025), '#8a5f35', [x + s * 0.05, y + 0.12, z]], ...[0, 1, 2].flatMap((r): Part[] => [-1, 1].map((k): Part => [box(0.008, 0.012, 0.12), '#5a4a38', [x + s * 0.064, y + 0.18 - r * 0.055, z + k * 0.1], [0, s * k * 0.14, 0]])),
      ...[-0.13, 0, 0.13].map((d): Part => [tube(0.055, 0.055, 0.02, 14), DULL, [x + s * 0.045, y - 0.14, z + d], [0, 0, Math.PI / 2]]),
    ]),
  ]
}
const HUNG = [-0.6, 0.6].map((d): [number, number, number] => [HANGING.x, HANGING.y + 0.12, HANGING.z + d])
/** A coach behind the west fence, and the post that tells where it goes. */
const COACH = { x: -11.4, z: 9.5 }
const coach = (): Part[] => {
  const spokes = (x: number, z: number, r: number): Part[] => [[ring(r, 0.045), DARK, [x, r + 0.03, z], [0, Math.PI / 2, 0]], [tube(0.07, 0.07, 0.12, 8), IRON, [x, r + 0.03, z], [0, 0, Math.PI / 2]], ...[0, 1, 2, 3].map((i): Part => [box(0.04, r * 1.95, 0.05), PALE, [x, r + 0.03, z], [i * 0.785, 0, 0]])]
  return [
    [box(1.3, 1.05, 2), '#5a1d20', [0, 1.35, 0]], [box(1.36, 0.12, 2.06), GOLD, [0, 0.92, 0]], [box(1.5, 0.1, 2.3), DARK, [0, 1.92, 0]], [box(1.2, 0.1, 2.1), WOOD, [0, 0.75, 0]], [box(1.36, 0.05, 2.06), GOLD, [0, 1.86, 0]],
    ...[-1, 1].flatMap((s): Part[] => [[box(0.03, 0.98, 0.72), '#451518', [s * 0.66, 1.34, 0]], ...[-0.68, 0, 0.68].map((z): Part => [box(0.03, 0.38, 0.4), '#d8b06a', [s * 0.672, 1.58, z], undefined, 0.5]), [ball(0.035, 7), GOLD, [s * 0.69, 1.28, 0.26]]]),
    // The driver's seat, trunks on the roof, and the shafts resting on the ground.
    [box(1.1, 0.1, 0.5), WOOD, [0, 1.25, 1.35]], [box(1.1, 0.5, 0.08), WOOD, [0, 0.98, 1.2]], [box(0.8, 0.34, 0.5), '#7a512b', [0.1, 2.14, -0.55]], [box(0.55, 0.26, 0.42), '#4a5f50', [-0.2, 2.1, 0.2]], [box(0.05, 0.36, 0.52), IRON, [0.3, 2.14, -0.55]],
    ...[-0.35, 0.35].map((x): Part => [box(0.06, 0.06, 1.9), PALE, [x, 0.42, 2.05], [0.33, 0, 0]]),
    ...[-0.74, 0.74].flatMap(x => [...spokes(x, -0.72, 0.5), ...spokes(x, 0.85, 0.4)]),
  ]
}
const signpost = (): Part[] => [
  [box(0.11, 3, 0.11), DARK, [-9.3, 1.5, 8.1]], [cone(0.1, 0.14, 4), IRON, [-9.3, 3.06, 8.1]], [box(0.06, 0.5, 1), WOOD, [-9.22, 2.5, 8.1]], [box(0.07, 0.05, 1.06), GOLD, [-9.22, 2.75, 8.1]], [box(0.07, 0.05, 1.06), GOLD, [-9.22, 2.25, 8.1]],
  // A wheel, so that it reads from far off.
  [ring(0.17, 0.025), GOLD, [-9.17, 2.5, 8.1], [0, Math.PI / 2, 0]], ...[0, 1, 2].map((i): Part => [box(0.02, 0.32, 0.025), GOLD, [-9.17, 2.5, 8.1], [i * 1.047, 0, 0]]),
]
const LAMP: [number, number, number] = [COACH.x + 0.78, 1.78, COACH.z + 1.12]
/** A soapbox behind the low wall, clear of where people walk on either side of it. */
export const CRIER: [number, number] = [-5.2, FRONT + 4.95]

/** Everything bought that can be seen, joined into one shape for each side of the front door. `beds` is how many goblins sleep here. */
export function props(owned: readonly string[], beds: number): { inside: BufferGeometry; outside: BufferGeometry | null } {
  const has = (id: string) => owned.includes(id), inside: BufferGeometry[] = [], outside: BufferGeometry[] = []
  inside.push(at(has('rack') ? rack() : lowRack(), mid(RACK.x0, RACK.x1), 0, mid(RACK.z0, RACK.z1)))
  const cots = has('bunks')
  REST_SPOTS.slice(0, Math.min(5, beds)).forEach(([x]) => inside.push(at(cots ? cot() : bed(), x, 0, -4.5, Math.PI / 2)))
  if (has('loft')) inside.push(build(loft(cots)))
  if (has('loft') && cots) for (const x of has('hall') ? [-5.3, -1.8] : [-4.8, -2.6]) inside.push(at(cot(), x, 2.24, -4.5))
  if (has('hall')) inside.push(build(feast()))
  if (has('vault')) inside.push(build(vault()))
  if (has('chute')) inside.push(build(chute()))
  if (has('abacus')) inside.push(build(abacus()))
  if (has('overseer')) inside.push(build(bell()))
  if (has('cases')) CASES.forEach(({ x, z, turn, w }, i) => {
    inside.push(at(build(caseOf(w)), x, 0, z, turn))
    const all = FINE[i]
    // The same goods on both boards, in another order.
    for (const [row, y] of [[0, 1.33], [1, 1.76]]) all.forEach((_, k) => inside.push(at(goods(all[(k + row) % all.length]).clone().scale(1.15, 1.15, 1.15).translate(((k + 0.5) / all.length - 0.5) * (w - 0.1), y, 0.11), x, 0, z, turn)))
  })
  PLINTHS.forEach(([x, z], i) => { if (has(PLINTH_IDS[i])) inside.push(at(build(plinth()), x, 0, z)) })
  if (has('sign2')) { outside.push(build(hanging())); for (const p of HUNG) outside.push(at(lantern(), ...p)) }
  if (has('coach')) { outside.push(at(build(coach()), COACH.x, 0, COACH.z), build(signpost()), at(lantern(), ...LAMP)) }
  if (has('crier')) outside.push(at(build([[box(0.62, 0.42, 0.5), WOOD, [0, 0.21, 0]], [box(0.68, 0.05, 0.56), PALE, [0, 0.44, 0]]]), CRIER[0], 0, CRIER[1]))
  return { inside: mergeGeometries(inside)!, outside: outside.length ? mergeGeometries(outside) : null }
}

/** The board over the door: bare wood until it is painted. */
function overDoor(painted: boolean): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = (c.width = 704), h = (c.height = 144)
  if (painted) {
    g.fillStyle = '#3a1518'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#b98f45'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20)
    g.fillStyle = '#e2bd68'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 92px ${TITLE}`
    g.fillText('Shop Ledger', w / 2, h * 0.53)
    for (const x of [58, w - 58]) { g.beginPath(); g.arc(x, h / 2, 22, 0, Math.PI * 2); g.fill() }
  } else {
    for (let i = 0; i < 3; i++) { g.fillStyle = ['#5b3d24', '#644429', '#53371f'][i]; g.fillRect(0, i * 48, w, 47) }
    for (let i = 0; i < 90; i++) { g.fillStyle = i % 2 ? 'rgba(20,10,4,.28)' : 'rgba(190,140,90,.12)'; g.fillRect(((i * 0.618) % 1) * w, ((i * 0.377) % 1) * h, 40 + ((i * 31) % 120), 1.5) }
    g.fillStyle = '#1d1209'; for (const y of [47, 95]) g.fillRect(0, y, w, 2)
    for (const x of [26, w - 26]) for (const y of [24, 72, 120]) { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill() }
  }
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
function charter(): CanvasTexture {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, w = (c.width = 300), h = (c.height = 390)
  g.fillStyle = '#e4d1a0'; g.fillRect(0, 0, w, h)
  g.strokeStyle = '#8a5a24'; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28)
  g.fillStyle = '#5a1d14'; g.textAlign = 'center'; g.font = `700 44px ${TITLE}`; g.fillText('Guild', w / 2, 66); g.fillText('Charter', w / 2, 108)
  g.fillStyle = '#5b4426'; for (let i = 0; i < 8; i++) for (let x = 38; x < w - 50 - (i === 7 ? 90 : 0); x += 20 + ((i * 7 + x) % 14)) g.fillRect(x, 140 + i * 18, 13 + ((x + i) % 9), 4)
  g.fillStyle = '#8f1f1c'; g.beginPath(); for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, r = 33 + Math.sin(i * 2.3) * 2.6; g.lineTo(w * 0.72 + Math.cos(a) * r, 322 + Math.sin(a) * r) } g.fill()
  g.strokeStyle = '#5f1110'; g.lineWidth = 4; g.beginPath(); g.arc(w * 0.72, 322, 21, 0, Math.PI * 2); g.stroke()
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

/** What you have bought, where you can see it. It follows the list of upgrades and changes no rule. */
export class BoughtView {
  readonly root = new Group()
  private readonly inside: Mesh
  private readonly outside: Mesh
  private readonly door: Mesh<PlaneGeometry, MeshStandardMaterial>
  private readonly glass = new Group()
  private readonly deed = new Group()
  private readonly lights = { sign2: new Group(), coach: new Group() }
  private person: Person | null = null
  private key = ''
  private painted: boolean | null = null

  constructor(private readonly material: MeshStandardMaterial) {
    const mesh = () => { const m = new Mesh(build([[box(0.01, 0.01, 0.01), DARK, [0, -1, 0]]]), material); m.castShadow = m.receiveShadow = true; this.root.add(m); return m }
    this.inside = mesh(); this.outside = mesh()
    this.door = new Mesh(new PlaneGeometry(2.2, 0.45), new MeshStandardMaterial({ roughness: 0.9, emissive: '#ffffff' }))
    this.door.position.set(-2, 2.76, FRONT + 0.24)
    const pane = new MeshStandardMaterial({ color: '#a9c4d8', transparent: true, opacity: 0.13, roughness: 0.08, metalness: 0.1, depthWrite: false, side: DoubleSide })
    for (const { x, z, turn, w } of CASES) this.glass.add(new Mesh(at(new PlaneGeometry(w, 0.86).translate(0, 1.75, 0.2), x, 0, z, turn) as PlaneGeometry, pane))
    const map = charter(), sheet = new Mesh(new PlaneGeometry(0.62, 0.8), new MeshStandardMaterial({ map, roughness: 0.9, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12 }))
    const frame = new Mesh(build([[box(0.74, 0.92, 0.03), '#2a1a0f', [0, 0, 0]], ...[-1, 1].flatMap((i): Part[] => [[box(0.76, 0.05, 0.05), GOLD, [0, i * 0.44, 0.01]], [box(0.05, 0.92, 0.05), GOLD, [i * 0.355, 0, 0.01]]])]), material)
    sheet.position.z = 0.02
    this.deed.add(frame, sheet)
    this.deed.position.set(IN.east - 0.03, 1.85, 2.65)
    this.deed.rotation.y = -Math.PI / 2
    // Painted light, like the fire across the street: a real lamp would cost every pixel on screen.
    const halo = new SpriteMaterial({ map: glow(), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }), burning = new MeshBasicMaterial({ color: '#ffd08a' })
    for (const [g, spots] of [[this.lights.sign2, HUNG], [this.lights.coach, [LAMP]]] as const) for (const p of spots) {
      const f = new Mesh(flame(), burning), h = new Sprite(halo)
      f.position.set(...p); h.position.set(...p); h.scale.setScalar(1.1)
      g.add(f, h)
    }
    this.root.add(this.door, this.glass, this.deed, this.lights.sign2, this.lights.coach)
  }

  /** Goods in the cases are built more roughly on low graphics. */
  restock(): void { this.key = '' }

  show(owned: readonly string[], beds: number): void {
    const key = `${beds} ${owned.join()}`
    if (key === this.key) return
    this.key = key
    const { inside, outside } = props(owned, beds)
    this.inside.geometry.dispose(); this.inside.geometry = inside
    this.outside.visible = !!outside
    if (outside) { this.outside.geometry.dispose(); this.outside.geometry = outside }
    const has = (id: string) => owned.includes(id)
    this.glass.visible = has('cases'); this.deed.visible = has('charter'); this.lights.sign2.visible = has('sign2'); this.lights.coach.visible = has('coach')
    if (this.painted !== has('sign1')) {
      this.painted = has('sign1')
      const m = this.door.material
      m.map?.dispose()
      m.map = m.emissiveMap = overDoor(this.painted)
      m.emissiveIntensity = this.painted ? 0.24 : 0.06
      m.needsUpdate = true
    }
  }

  /** The crier stands outside, and is only drawn while you are out there and not close enough to fill the picture. */
  update(s: GameState, dt: number, [x, z]: readonly [number, number], eye: { x: number; z: number }): void {
    const here = s.upgrades.includes('crier') && z > FRONT && x < 14
    if (here && !this.person) {
      const p = (this.person = new Person(77, 'customer', 'townsfolk', false)), hand = new Mesh(build([[tube(0.014, 0.014, 0.12, 6), WOOD, [0, -0.02, 0]], [turned([[0.001, 0], [0.03, -0.01], [0.045, -0.06], [0.07, -0.12], [0.06, -0.12]], 12), GOLD, [0, -0.08, 0]]]), this.material)
      p.palm.add(hand)
      p.root.position.set(CRIER[0], 0.46, CRIER[1])
      p.root.rotation.y = Math.PI
      this.root.add(p.root)
    }
    if (!this.person) return
    this.person.root.visible = here && Math.hypot(eye.x - CRIER[0], eye.z - CRIER[1]) > 1.6
    if (this.person.root.visible) { this.person.turn(Math.max(-0.8, Math.min(0.8, (x - CRIER[0]) * 0.3)), -1, dt); this.person.animate(dt, 0, { inspect: true, speaking: Math.sin(performance.now() / 2600) > 0 }) }
  }
}
