import { BoxGeometry, BufferAttribute, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Euler, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { byId } from '../sim/catalog'

type V = [number, number, number]
/** One coloured piece of a model: shape, colour, position, rotation. */
export type Part = [BufferGeometry, string, V, V?]
export const box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z)
export const tube = (r0: number, r1: number, h: number, n = 10) => new CylinderGeometry(r0, r1, h, n)
export const ball = (r: number, n = 10) => new SphereGeometry(r, n, Math.max(6, n - 2))
export const cone = (r: number, h: number, n = 10) => new ConeGeometry(r, h, n)
export const rock = (r: number) => new IcosahedronGeometry(r, 0)
export const ring = (r: number, t: number) => new TorusGeometry(r, t, 6, 14)

/** Joins pieces into one shape with colours baked in, so each model is a single draw. */
export function build(parts: Part[]): BufferGeometry {
  const c = new Color(), m = new Matrix4(), q = new Quaternion(), one = new Vector3(1, 1, 1)
  const all = parts.map(([shape, color, at, turn = [0, 0, 0]]) => {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.applyMatrix4(m.compose(new Vector3(...at), q.setFromEuler(new Euler(...turn)), one))
    g.deleteAttribute('uv')
    c.set(color)
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new BufferAttribute(a, 3))
    return g
  })
  const g = mergeGeometries(all)
  g.computeBoundingSphere()
  return g
}

const WOOD = '#7a4f2c', DARK = '#4a3020', STEEL = '#b9c2c9', IRON = '#7d858b', GOLD = '#d9a441', LEATHER = '#8a5a34'
const bottle = (liquid: string, tall = 1): Part[] => [[tube(0.045, 0.055, 0.12 * tall, 9), liquid, [0, 0.06 * tall, 0]], [tube(0.018, 0.03, 0.05, 8), '#cfe3df', [0, 0.12 * tall + 0.025, 0]], [tube(0.022, 0.02, 0.025, 7), WOOD, [0, 0.12 * tall + 0.06, 0]]]
const blade = (h: number, w: number, metal: string, grip = LEATHER): Part[] => [[box(w, h, 0.012), metal, [0, 0.1 + h / 2, 0]], [cone(w * 0.6, 0.05, 4), metal, [0, 0.125 + h, 0]], [box(w * 3.2, 0.02, 0.03), GOLD, [0, 0.1, 0]], [tube(0.012, 0.012, 0.09, 6), grip, [0, 0.05, 0]]]
const pole = (h: number, head: Part[]): Part[] => [[tube(0.012, 0.012, h, 6), WOOD, [0, h / 2, 0]], ...head]
const lump = (color: string, n = 3): Part[] => Array.from({ length: n }, (_, i): Part => [rock(0.05), color, [(i - (n - 1) / 2) * 0.06, 0.045 + (i % 2) * 0.03, (i % 2) * 0.03]])
const bar = (color: string): Part[] => [[box(0.07, 0.04, 0.16), color, [0, 0.02, 0]], [box(0.05, 0.035, 0.14), color, [0, 0.055, 0]]]
const cask = (color: string): Part[] => [[tube(0.06, 0.06, 0.15), color, [0, 0.075, 0]], [ring(0.061, 0.006), IRON, [0, 0.03, 0], [1.57, 0, 0]], [ring(0.061, 0.006), IRON, [0, 0.12, 0], [1.57, 0, 0]]]
const shield = (color: string, r = 0.1): Part[] => [[tube(r, r, 0.02, 14), color, [0, r, 0], [1.4, 0, 0]], [ball(0.03, 8), STEEL, [0, r, 0.02]], [ring(r, 0.008), IRON, [0, r, 0], [-0.17, 0, 0]]]

const SHAPES: Record<string, () => Part[]> = {
  bread: () => [[ball(0.07), '#c98a45', [-0.035, 0.05, 0]], [ball(0.075), '#d79a52', [0.03, 0.055, 0]], [box(0.05, 0.012, 0.02), '#f0cf94', [0.02, 0.125, 0], [0, 0.6, 0]]],
  apples: () => [[ball(0.045), '#b3372e', [-0.04, 0.045, 0]], [ball(0.045), '#c4483a', [0.04, 0.045, 0.02]], [ball(0.045), '#8f9f3a', [0, 0.11, 0]]],
  cheese: () => [[tube(0.085, 0.085, 0.07, 14), '#e3b445', [0, 0.035, 0]], [box(0.05, 0.05, 0.05), '#f3d98a', [0.05, 0.06, 0.05], [0, 0.7, 0]]],
  honey: () => [[tube(0.05, 0.045, 0.1), '#d98a1e', [0, 0.05, 0]], [tube(0.055, 0.055, 0.02), '#efe2c0', [0, 0.11, 0]]],
  trail_rations: () => [[box(0.13, 0.08, 0.09), '#a88a5c', [0, 0.04, 0]], [box(0.015, 0.085, 0.095), DARK, [0, 0.042, 0]]],
  herbs: () => [[cone(0.05, 0.16, 6), '#4f8a43', [-0.03, 0.09, 0], [0, 0, 0.3]], [cone(0.05, 0.18, 6), '#6aa552', [0.02, 0.1, 0]], [tube(0.025, 0.025, 0.02), '#cbb27a', [0, 0.05, 0]]],
  glass: () => bottle('#a9d3d6', 0.9),
  twine: () => [[tube(0.05, 0.05, 0.08), '#c8ab74', [0, 0.05, 0]], [tube(0.06, 0.06, 0.012), WOOD, [0, 0.006, 0]], [tube(0.06, 0.06, 0.012), WOOD, [0, 0.096, 0]]],
  oak: () => [0, 1, 2].map((i): Part => [box(0.05, 0.025, 0.24), ['#a5743f', '#94683a', '#b07f49'][i], [(i - 1) * 0.055, 0.015 + (i === 1 ? 0.027 : 0), 0]]),
  leather: () => [[tube(0.05, 0.05, 0.18), LEATHER, [0, 0.05, 0], [1.57, 0, 0]], [tube(0.052, 0.052, 0.015), DARK, [0, 0.05, 0.03], [1.57, 0, 0]]],
  silk: () => [[tube(0.045, 0.045, 0.2), '#a34b83', [0, 0.05, 0], [1.57, 0, 0]], [tube(0.02, 0.02, 0.22), WOOD, [0, 0.05, 0], [1.57, 0, 0]]],
  dagger: () => blade(0.13, 0.026, STEEL), iron_sword: () => blade(0.24, 0.03, IRON), steel_sword: () => blade(0.26, 0.032, '#dfe7ec'), runeblade: () => blade(0.27, 0.036, '#8fd0ff', '#3a2a5a'),
  short_bow: () => [[new TorusGeometry(0.13, 0.009, 6, 14, 3.1), WOOD, [0, 0.13, 0], [0, 0, 1.57]], [box(0.004, 0.25, 0.004), '#e5dcc3', [0, 0.13, 0]]],
  longbow: () => [[new TorusGeometry(0.15, 0.01, 6, 14, 3.1), DARK, [0, 0.15, 0], [0, 0, 1.57]], [box(0.004, 0.29, 0.004), '#e5dcc3', [0, 0.15, 0]]],
  spear: () => pole(0.26, [[cone(0.02, 0.07, 5), STEEL, [0, 0.29, 0]]]),
  halberd: () => pole(0.27, [[box(0.09, 0.07, 0.01), STEEL, [0.045, 0.23, 0]], [cone(0.016, 0.06, 5), STEEL, [0, 0.29, 0]]]),
  war_axe: () => pole(0.24, [[box(0.07, 0.09, 0.012), STEEL, [0.045, 0.2, 0]], [box(0.05, 0.05, 0.012), IRON, [-0.03, 0.2, 0]]]),
  mace: () => pole(0.2, [[rock(0.045), IRON, [0, 0.22, 0]]]),
  cap: () => [[new SphereGeometry(0.08, 12, 6, 0, 6.3, 0, 1.57), LEATHER, [0, 0.02, 0]], [tube(0.088, 0.088, 0.022, 14), DARK, [0, 0.011, 0]]],
  steel_helm: () => [[new SphereGeometry(0.08, 12, 6, 0, 6.3, 0, 1.57), STEEL, [0, 0.05, 0]], [tube(0.08, 0.08, 0.05, 12), IRON, [0, 0.025, 0]], [box(0.014, 0.06, 0.02), GOLD, [0, 0.05, 0.08]]],
  gloves: () => [-1, 1].map((i): Part => [box(0.05, 0.03, 0.12), i < 0 ? '#9b6a3e' : '#8d5f37', [i * 0.035, 0.016, 0], [0, i * 0.2, 0]]),
  boots: () => [-1, 1].flatMap((i): Part[] => [[tube(0.03, 0.032, 0.1, 8), DARK, [i * 0.04, 0.07, -0.02]], [box(0.05, 0.035, 0.11), '#5c3b25', [i * 0.04, 0.018, 0.015]]]),
  buckler: () => shield(WOOD), kite_shield: () => [[box(0.15, 0.17, 0.02), '#8c2f2b', [0, 0.14, 0], [-0.17, 0, 0]], [cone(0.105, 0.09, 4), '#8c2f2b', [0, 0.03, 0.01], [3.14, 0.785, 0]], [box(0.02, 0.17, 0.028), GOLD, [0, 0.14, 0], [-0.17, 0, 0]]],
  coal: () => lump('#26262b'), moonstone: () => lump('#a9c8ff', 2), iron: () => bar('#828b92'), steel: () => bar('#c3ccd4'),
  ale: () => cask('#8a5529'), spiced_wine: () => cask('#6b2634'),
  silver_ring: () => [[ring(0.045, 0.012), '#dfe6ec', [0, 0.057, 0]], [rock(0.018), '#6fc7ff', [0, 0.115, 0]]], lucky_coin: () => [[tube(0.05, 0.05, 0.012, 16), GOLD, [0, 0.05, 0], [1.4, 0, 0]]],
}
const LIQUIDS: Record<string, string> = { salve: '#7fb069', antidote: '#4fae9b', healing: '#c43b4a' }
function parts(id: string): Part[] {
  if (SHAPES[id]) return SHAPES[id]()
  const { category } = byId(id)
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360
  if (category === 'potions') return bottle(LIQUIDS[id] ?? `hsl(${h}, 60%, 50%)`, 1.15)
  if (category === 'armor') return [[box(0.16, 0.17, 0.08), id === 'plate' || id === 'chainmail' ? STEEL : LEATHER, [0, 0.09, 0]], [ball(0.04, 8), IRON, [-0.09, 0.16, 0]], [ball(0.04, 8), IRON, [0.09, 0.16, 0]]]
  if (category === 'curios') return [[box(0.1, 0.08, 0.08), DARK, [0, 0.04, 0]], [rock(0.045), `hsl(${h}, 65%, 60%)`, [0, 0.12, 0]]]
  if (category === 'food') return [[tube(0.08, 0.06, 0.07, 12), '#a88250', [0, 0.035, 0]], [ball(0.05, 8), `hsl(${h % 50}, 55%, 50%)`, [0, 0.09, 0]]]
  return lump(`hsl(${h}, 25%, 50%)`)
}
const cache = new Map<string, BufferGeometry>()
export function goods(id: string): BufferGeometry {
  let g = cache.get(id)
  if (!g) cache.set(id, (g = build(parts(id))))
  return g
}

export const crate = () => build([
  [box(0.6, 0.04, 0.6), '#6b4728', [0, 0.02, 0]],
  ...[-1, 1].flatMap((i): Part[] => [0, 1].flatMap((k): Part[] => [[box(0.6, 0.14, 0.03), k ? '#85592f' : '#7a502a', [0, 0.12 + k * 0.16, i * 0.285]], [box(0.03, 0.14, 0.6), k ? '#7d532c' : '#8a5e33', [i * 0.285, 0.12 + k * 0.16, 0]]])),
  ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]): Part => [box(0.06, 0.4, 0.06), '#543519', [x * 0.27, 0.2, z * 0.27]]),
])
/** Shelf facing +z, three boards of two places each. */
export const BOARDS = [0.32, 0.98, 1.64]
export const shelf = () => build([
  [box(2.4, 2.2, 0.04), '#3d2817', [0, 1.1, -0.32]],
  ...[-1.18, 0, 1.18].map((x): Part => [box(0.06, 2.25, 0.62), '#5d3d22', [x, 1.12, 0]]),
  ...[...BOARDS, 2.24].map((y): Part => [box(2.4, 0.05, 0.66), '#704a29', [0, y - 0.025, 0]]),
  [box(2.4, 0.26, 0.6), '#4b301b', [0, 0.13, 0]],
])
export const counter = () => build([
  [box(0.7, 0.98, 3.1), '#553720', [0, 0.49, 0]], [box(0.92, 0.07, 3.3), '#85582f', [0, 1.01, 0]],
  ...[-1.2, -0.4, 0.4, 1.2].map((z): Part => [box(0.04, 0.7, 0.62), '#6b4728', [-0.36, 0.5, z]]),
  [box(0.34, 0.05, 0.46), '#6e1f24', [0.1, 1.07, 1]], [box(0.3, 0.02, 0.42), '#eadfbf', [0.1, 1.105, 1]],
  [tube(0.1, 0.13, 0.04), GOLD, [0.05, 1.065, -0.9]], [tube(0.012, 0.012, 0.34, 6), GOLD, [0.05, 1.23, -0.9]], [box(0.02, 0.02, 0.42), GOLD, [0.05, 1.4, -0.9]],
  [tube(0.09, 0.05, 0.03), GOLD, [0.05, 1.25, -1.1]], [tube(0.09, 0.05, 0.03), GOLD, [0.05, 1.25, -0.7]],
])
export const rack = () => build([
  ...[-1.95, 0, 1.95].flatMap((x): Part[] => [[box(0.08, 2.3, 0.08), '#5d3d22', [x, 1.15, -0.34]], [box(0.08, 2.3, 0.08), '#5d3d22', [x, 1.15, 0.34]]]),
  ...[0.3, 0.98, 1.66, 2.3].map((y): Part => [box(4, 0.05, 0.78), '#6b4728', [0, y, 0]]),
  ...[[-1.4, 0.33, 0.5], [-0.7, 0.33, 0.4], [0.6, 0.33, 0.55], [1.5, 0.33, 0.45], [-1.3, 1.01, 0.4], [1, 1.01, 0.5]].map(([x, y, q], i): Part => [box(q, q * 0.75, 0.5), ['#8a6a3c', '#6f5a40', '#7a512b'][i % 3], [x, y + q * 0.375, 0]]),
  ...[[-0.5, 1.01], [1.6, 1.69], [-1.5, 1.69]].map(([x, y]): Part => [ball(0.2, 9), '#a08a63', [x, y + 0.16, 0]]),
])
export const barrel = () => build([[tube(0.26, 0.26, 0.75, 14), '#6a4425', [0, 0.38, 0]], [tube(0.3, 0.3, 0.32, 14), '#74502d', [0, 0.38, 0]], [tube(0.305, 0.305, 0.04, 14), IRON, [0, 0.2, 0]], [tube(0.305, 0.305, 0.04, 14), IRON, [0, 0.56, 0]]])
export const lantern = () => build([[tube(0.09, 0.11, 0.03, 8), '#2b2420', [0, -0.13, 0]], [cone(0.13, 0.09, 8), '#2b2420', [0, 0.16, 0]], ...[0, 1, 2, 3].map((i): Part => [box(0.012, 0.26, 0.012), '#2b2420', [Math.cos(i * 1.57) * 0.085, 0, Math.sin(i * 1.57) * 0.085]])])
export const flame = () => build([[ball(0.05, 8), '#ffffff', [0, -0.05, 0]], [cone(0.045, 0.12, 8), '#ffffff', [0, 0.02, 0]]])
/** A nailed-up doorway: rooms that open later. */
export const boarded = () => build([[box(1.2, 2.1, 0.08), '#22170e', [0, 1.05, 0]], ...[0.4, 0.95, 1.5, 1.9].map((y, i): Part => [box(1.5, 0.17, 0.05), i % 2 ? '#7b5430' : '#6a4626', [0, y, 0.07], [0, 0, (i % 2 ? 1 : -1) * 0.09]])])
/** The notice board, with a sheet of paper for each open deal. */
export const board = (papers: number) => build([
  [box(1.5, 0.95, 0.05), '#6b4a2c', [0, 1.6, 0]], ...[-1, 1].flatMap((i): Part[] => [[box(1.62, 0.08, 0.09), DARK, [0, 1.6 + i * 0.5, 0]], [box(0.08, 1.08, 0.09), DARK, [i * 0.78, 1.6, 0]]]),
  ...Array.from({ length: Math.min(6, papers) }, (_, i): Part[] => { const x = -0.48 + (i % 3) * 0.48, y = 1.82 - Math.floor(i / 3) * 0.44, turn = ((i * 37) % 7 - 3) * 0.04; return [[box(0.3, 0.36, 0.012), ['#e6d9b4', '#d9c79a', '#efe6cc'][i % 3], [x, y, 0.035], [0, 0, turn]], [ball(0.018, 6), '#b8402f', [x, y + 0.15, 0.05]]] }).flat(),
])
export const hatch = () => build([[box(1.3, 0.06, 1.1), '#3f2a18', [0, 0.03, 0]], [box(1.1, 0.05, 0.2), '#6d4828', [0, 0.08, -0.25]], [box(1.1, 0.05, 0.2), '#6d4828', [0, 0.08, 0.1], [0, 0.1, 0]], [ring(0.08, 0.014), IRON, [0, 0.1, 0.38], [1.57, 0, 0]]])
export const forge = () => build([
  [box(1.7, 0.85, 1), '#59524c', [0, 0.42, 0]], [box(1.5, 0.12, 0.8), '#2a2421', [0, 0.88, 0]], [box(1.8, 0.7, 0.5), '#4c4641', [0, 2, -0.22]], [box(1.1, 1.2, 0.45), '#443e3a', [0, 2.8, -0.22]],
  ...[-0.8, 0.8].map((x): Part => [box(0.16, 1.1, 0.4), '#4c4641', [x, 1.3, -0.25]]), [tube(0.02, 0.02, 0.9, 6), IRON, [0.6, 0.98, 0.35], [1.2, 0, 0.4]],
])
export const coals = () => build(Array.from({ length: 22 }, (_, i): Part => [rock(0.09 + (i % 3) * 0.02), i % 3 ? '#ff7a2a' : '#ffc14d', [((i * 0.37) % 1) * 1.1 - 0.55, 0.96, ((i * 0.61) % 1) * 0.5 - 0.25]]))
export const anvil = () => build([[tube(0.2, 0.24, 0.5, 9), '#5a3b22', [0, 0.25, 0]], [box(0.2, 0.14, 0.2), IRON, [0, 0.57, 0]], [box(0.5, 0.13, 0.24), '#8b949b', [0, 0.7, 0]], [cone(0.1, 0.26, 8), '#8b949b', [-0.36, 0.71, 0], [0, 0, 1.57]], [box(0.05, 0.05, 0.3), WOOD, [0.12, 0.79, 0.05], [0, 0.5, 0]], [box(0.16, 0.1, 0.1), STEEL, [0.05, 0.81, -0.08], [0, 0.5, 0]]])
export const bench = () => build([
  [box(2.4, 0.08, 0.75), '#7b5230', [0, 0.92, 0]], ...[-1.1, 1.1].flatMap((x): Part[] => [-0.3, 0.3].map((z): Part => [box(0.09, 0.9, 0.09), '#5a3b22', [x, 0.45, z]])),
  [box(2.2, 0.05, 0.6), '#5a3b22', [0, 0.3, 0]], [box(2.3, 0.05, 0.25), '#6b4728', [0, 1.6, -0.24]],
  [ball(0.24, 12), '#2d2f33', [0.55, 1.1, 0.02]], [ring(0.21, 0.025), '#3d4046', [0.55, 1.27, 0.02], [1.57, 0, 0]],
  ...['#c43b4a', '#4fae9b', '#7fb069', '#8a6fd0', '#d9a441'].flatMap((color, i) => bottle(color, 0.9 + (i % 2) * 0.4).map(([g, c2, p, r]): Part => [g, c2, [p[0] - 0.9 + i * 0.36, p[1] + 1.625, p[2] - 0.24], r])),
  [tube(0.09, 0.06, 0.1), '#b9a27a', [-0.3, 1.01, 0.1]], [tube(0.015, 0.02, 0.16, 6), '#8b7a5a', [-0.27, 1.1, 0.1], [0, 0, 0.4]], [box(0.34, 0.03, 0.26), '#e6d9b8', [-0.8, 0.975, 0.08], [0, 0.2, 0]],
])
export const brew = () => build([[tube(0.2, 0.2, 0.02, 14), '#8dff9a', [0.55, 1.27, 0.02]]])
export const bed = () => build([[box(0.75, 0.16, 0.6), '#a88c4c', [0, 0.08, 0]], [box(0.6, 0.07, 0.5), '#5b4a6b', [0.05, 0.19, 0]], [ball(0.12, 8), '#d8caa0', [-0.27, 0.22, 0]]])
