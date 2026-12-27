import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, LOD, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, PlaneGeometry, type Scene, Sprite, SpriteMaterial, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { FRONT, MARKET, type Rect, RIVAL_SHOP, SETBACK, YARD } from '../sim/layout'
import { layerOf, matOf, pieces } from './gfx'
import { LENT } from './lights'
import { flame, heap, lantern, model, spot } from './models'
import { crown, earth, herbs, lit, needles, only, outside, panes, passes, raw, rounded, sky, veil, water } from './outdoors'
import { PINES, TREES } from './season'
import { glow } from './textures'

/** Everything outside the player's own building that never moves: ground, sky, trees, the town across the street and the rival's shop. */
export interface Town { chimneys: [number, number, number][]; /** The rival's shop, drawn only near it. */ market: Group; dome: Mesh; flicker(t: number): void }

/** The twelve across the street: how far each stands back, and how crooked. */
const HOUSES: [back: number, turn: number][] = [[0.95, 0.02], [0.6, -0.015], [1.85, 0.012], [0.95, 0.02], [0.75, -0.012], [0.7, 0.02], [1.0, -0.02], [0.8, 0.015], [0.9, 0.012], [0.65, -0.02], [1.0, 0.014], [0.8, -0.015]]
/** Smoke leaves here, in each house's own place (tools/gfx/town.py prints them). */
const POTS: [number, number, number][] = [[-1.59, 9.08, 3.07], [1.51, 6.96, 3.35], [-1.68, 8.65, 2.98], [1.29, 11.14, 3.19], [-1.74, 8.96, 3.1], [1.38, 8.42, 3.3], [-1.62, 8.84, 3.16], [1.43, 8.91, 3], [-1.38, 10.9, 3.21], [1.57, 7.19, 3.35], [-1.59, 8.68, 3.08], [1.54, 9.18, 3.1]]
const even = (i: number, k = 0.618) => (i * k) % 1
/** Land rises behind the houses and, a little, beyond the yard. */
const hill = (x: number, z: number): number => Math.max(0, Math.min(9, (z - 20) * 0.2)) + Math.max(0, Math.min(1.6, (-17 - z) * 0.1)) + (z > 20 || z < -17 ? 0.35 * Math.sin(x * 0.21) * Math.sin(z * 0.17) : 0)
export const many = (g: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial, all: Matrix4[], cast = false, tint?: (i: number) => Color): InstancedMesh => {
  const m = new InstancedMesh(g, material, all.length)
  all.forEach((p, i) => { m.setMatrixAt(i, p); if (tint) m.setColorAt(i, tint(i)) })
  m.computeBoundingSphere(); m.castShadow = cast; m.receiveShadow = true
  return m
}
/** Throws shadows for something finer, and is never seen itself. */
const caster = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
const still = (g: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial, to: Object3D, cast: boolean, at?: Matrix4) => { const m = new Mesh(g, material); if (at) m.applyMatrix4(at); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m }
/** The fine shape, a rough one that throws its shadow, and the rough one alone on slow graphics. */
const three = (file: string, node: string, to: Object3D, at?: Matrix4) => { only(still(model(file, node), outside, to, false, at), { rich: true }); only(still(model(file, node + '@low'), caster, to, true, at), { rich: true }); only(still(model(file, node + '@low'), outside, to, false, at), { rich: false }) }
/** The fences of split pales around the yard and beside the shop, where FENCES in layout.ts says. For whoever builds the shop itself. */
export function homeFences(to: Object3D): void { three('town-walls', 'west', to); three('town-walls', 'yard', to) }

/** A piece of ground with its surface, from a height at every point. Holes are left out. */
function land(r: Rect, step: number, at: (x: number, z: number) => number, grown: (x: number, z: number) => number, holes: Rect[] = [], name = 'dirt', tone = 0.3): BufferGeometry {
  const nx = Math.round((r.x1 - r.x0) / step), nz = Math.round((r.z1 - r.z0) / step), g = new PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0, nx, nz).rotateX(-Math.PI / 2).translate((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2), p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setY(i, at(p.getX(i), p.getZ(i)))
  const ix = g.index!, keep: number[] = [], inside = (v: number, a: number, b: number) => v > a - step * 0.02 && v < b + step * 0.02
  for (let i = 0; i < ix.count; i += 3) { const all = [0, 1, 2].map(k => ix.getX(i + k)), x = all.reduce((s, k) => s + p.getX(k), 0) / 3, z = all.reduce((s, k) => s + p.getZ(k), 0) / 3; if (!holes.some(h => inside(x, h.x0, h.x1) && inside(z, h.z0, h.z1))) keep.push(...all) }
  g.setIndex(keep); g.computeVertexNormals()
  const { metres, mean } = matOf(name), n = p.count, uv = new Float32Array(n * 2), color = new Float32Array(n * 3), green = new Float32Array(n), c = new Color('#4a3c2e')
  for (let i = 0; i < n; i++) { const x = p.getX(i), z = p.getZ(i), k = 0.85 + tone * Math.sin(x * 0.9 + z * 0.6) * Math.sin(z * 1.3 - x * 0.4); uv.set([x / metres, z / metres], i * 2); color.set(name === 'dirt' ? [(c.r / mean[0]) * k, (c.g / mean[1]) * k, (c.b / mean[2]) * k] : [0.5 * k, 0.49 * k, 0.48 * k], i * 3); green[i] = grown(x, z) }
  for (const [k, a, size] of [['uv', uv, 2], ['color', color, 3], ['grown', green, 1], ['surf', new Float32Array(n * 2), 2], ['layer', new Float32Array(n).fill(layerOf(name)), 1]] as const) g.setAttribute(k, new BufferAttribute(a, size))
  return g
}
const STRIP: Rect = { x0: -36, x1: 60, z0: 6.95, z1: 15.3 }, HOME: Rect = { x0: -12, x1: 9, z0: -10, z1: 7 }

export function buildTown({ scene }: { scene: Scene }): Town {
  const chimneys: [number, number, number][] = [], glass: BufferGeometry[] = [], lanterns: Vector3[] = [], street = new Group(), market = new Group(), rich = { rich: true } as const, low = { rich: false } as const, snowy = { season: ['winter' as const], rich: true }
  const window = (file: string, node: string, at: Matrix4) => { const g = raw(file, 'panes_' + node).applyMatrix4(at), c = g.getAttribute('color'), k = even(glass.length + 1, 0.377); for (let i = 0; i < c.count; i++) c.setX(i, (c.getX(i) + k) % 1); glass.push(g) }
  const lamp = (node: string, at: Matrix4) => { const p = pieces('town-houses').find(p => p.node === `lamp0_${node}`); if (p) { p.geometry.computeBoundingBox(); lanterns.push(p.geometry.boundingBox!.getCenter(new Vector3()).applyMatrix4(at)) } }
  const house = (i: number, at: Matrix4) => { const node = `house${i}`; three('town-houses', node, street, at); window('town-houses', node, at); lamp(node, at); only(still(model('town-houses', 'snow_' + node), outside, street, false, at), snowy) }

  // The ground: cobbles where people walk, one stone at a time near you, and earth and grass around them.
  for (let i = 0; i < 8; i++) {
    const x = STRIP.x0 + i * 12, near = new Group(), tile = new LOD()
    still(model('town-street', 'cobbles'), earth, near, false).position.set(-6, 0, -11); still(model('town-street', 'water'), water, near, false).position.set(-6, 0, -11)
    const flat = land({ x0: -6, x1: 6, z0: STRIP.z0 - 11, z1: STRIP.z1 - 11 }, 1.5, () => -0.004, () => 0, [], 'cobbles', 0.12)
    tile.addLevel(near, 0); tile.addLevel(new Mesh(flat, earth), 14); tile.position.set(x + 6, 0, 11); street.add(only(tile, rich)); only(still(flat, earth, street, false), low).position.copy(tile.position)
  }
  const wild = (x: number, z: number) => (z > 15 ? 0.55 : z > SETBACK && x > -9 && x < 30 ? 0.18 + 0.55 * Math.max(0, 1 - (z - SETBACK) / 0.7) : 0.85)
  still(land({ x0: -66, x1: 90, z0: -52, z1: 62 }, 1, (x, z) => (x > STRIP.x0 && x < STRIP.x1 && z > STRIP.z0 && z < STRIP.z1 ? -0.08 : -0.02 + hill(x, z)), wild, [HOME, { x0: MARKET.x0, x1: 30, z0: SETBACK, z1: 7 }]), earth, scene, false)
  // Beside the rival, set back from the street, it is trodden earth.
  still(land({ x0: MARKET.x0, x1: 30, z0: SETBACK, z1: 7.1 }, 0.15, (x, z) => -0.006 + 0.005 * Math.sin(x * 2.1 + z) * Math.sin(z * 3.3 - x * 0.7) - (z > 7 ? 0.02 : 0), wild, [RIVAL_SHOP]), earth, scene, false)
  still(land({ x0: 1, x1: 9, z0: -10, z1: -4 }, 0.5, () => -0.03, (x, z) => 0.2 + 0.5 * Math.max(0, 1 - Math.min(x - 1, 9 - x, z + 10) / 0.8)), earth, scene, false)

  HOUSES.forEach(([back, turn], i) => { const at = spot(-20 + i * 5.9, 0, FRONT + 7 + back, turn); house(i, at); if (i % 2) chimneys.push(new Vector3(...POTS[i]).applyMatrix4(at).toArray()) })
  // Others beside the shop and beyond the market, and roofs upon roofs behind.
  for (const [i, x, z, turn] of [[3, -17.6, 5.4, 0], [6, -23.8, 5.9, 0.03], [8, 35.2, 5.3, -0.02], [1, 41.4, 5.8, 0], [11, 47.2, 5.6, 0.02]]) house(i, spot(x, 0, z, Math.PI + turn))
  const behind: [BufferGeometry, Matrix4][] = [], back = (i: number, at: Matrix4) => { behind.push([model('town-houses', `house${i}@low`), at]); window('town-houses', `house${i}`, at) }
  for (let i = 0; i < 27; i++) { const row = Math.floor(i / 14), x = -23 + (i % 14) * 6.1 + row * 3.1 + Math.sin(i * 2.7) * 0.8, z = 26.5 + row * 7.5 + Math.sin(i * 1.9); back((i * 5 + 3 + row * 4) % 12, spot(x, hill(x, z) - 0.6, z, [0, 0.12, Math.PI / 2, -0.1, -Math.PI / 2][i % 5], 1 + even(i, 0.29) * 0.12)) }
  for (let i = 0; i < 6; i++) back((i * 7 + 1) % 12, spot(13 + i * 6.4, 0, -14.5 - even(i, 0.7) * 2, Math.PI + 0.1 * Math.sin(i * 3)))
  street.add(heap(behind, outside, false))
  const far: [string, number, number, number, number][] = [['church', -13, 4.1, 41, 0.12], ['keep', 17, 9.5, 52, -0.1], ['gate', -31.5, 0, 11, -Math.PI / 2], ['gate', 54, 0, 11, Math.PI / 2], ['tower', -28, 0, -25, 0], ['tower', 2, 0, -27, 0], ['tower', 32, 0, -27, 0], ['tower', 55, 0, -14, 0]]
  for (let i = 0; i < 8; i++) far.push(['wall', -22 + i * 10.5, 0.3, -27, Math.PI])
  for (const x of [-31.5, 54]) for (const z of [-0.6, -12.4, 22.8, 34.6]) far.push(['wall', x, 0.3, z, x < 0 ? -Math.PI / 2 : Math.PI / 2])
  scene.add(heap(far.map(([n, x, y, z, turn]) => [model('town-far', n), spot(x, y, z, turn)]), outside, false))
  for (const [n, x, y, z, turn] of far) if (n !== 'wall') window('town-far', n, spot(x, y, z, turn))

  // The low wall along the street.
  three('town-walls', 'street', street)

  // Spruces and broad trees, each its own size and turn. Further off stand more, more simply made.
  const fir = (low: string) => [0, 1, 2].map(i => rounded(raw('trees', `leaves_fir${i}${low}`), 1.6, 3.2)), fine = fir(''), few = fir('@low'), places: Matrix4[][] = [[], [], []], away: Matrix4[][] = [[], [], []]
  PINES.forEach(([x, z, h], i) => places[i % 3].push(spot(x, 0, z, i * 2.4, h / 6)))
  // Only these stand near enough for their shadows to be seen, and rough ones do for that.
  for (const i of [0, 1, 2]) scene.add(only(many(few[i], veil, [...places[i]], true), rich))
  for (let i = 0; i < 90; i++) { const x = -34 + even(i) * 92, z = -12.5 - even(i, 0.755) * 13, h = 5 + even(i, 0.31) * 4.5; if (!behind.some(([, m]) => Math.hypot(m.elements[12] - x, m.elements[14] - z) < 4.2) && !PINES.some(p => Math.hypot(p[0] - x, p[1] - z) < 2)) (i % 3 ? away : places)[i % 3].push(spot(x, hill(x, z), z, i, h / 6)) }
  for (let i = 0; i < 26; i++) { const x = -30 + even(i) * 84, z = 43 + even(i, 0.755) * 12; away[i % 3].push(spot(x, hill(x, z), z, i, 1.1 + even(i, 0.31) * 0.7)) }
  for (const i of [0, 1, 2]) scene.add(only(many(fine[i], needles, places[i]), rich), only(many(few[i], needles, places[i]), low), many(few[i], needles, away[i]), many(model('trees', `fir${i}`), outside, places[i]), many(model('trees', `fir${i}@low`), outside, away[i]))
  /** Branches are cut back where people walk, where the camera follows them, and where a building stands. */
  const cut = (g: BufferGeometry, m: Matrix4) => {
    const out = g.clone(), p = g.getAttribute('position'), all = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i), left: number[] = [], v = new Vector3(), c = new Vector3()
    for (let i = 0; i < all.length; i += 3) {
      c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, all[i + k])); c.divideScalar(3).applyMatrix4(m)
      const { x, y, z } = c, rag = 0.2 * Math.sin(x * 5 + z * 3) + 0.15 * Math.sin(z * 11 - x * 4), at = (x0: number, z0: number, x1: number, z1: number, top: number) => x > x0 - 0.3 + rag && x < x1 + 0.3 + rag && z > z0 - 0.3 + rag && z < z1 + 0.3 + rag && y < top + rag
      if (!at(-9, FRONT, MARKET.x1, 11.6, 3.9) && !at(MARKET.x0, SETBACK, MARKET.x1, 11.6, 3.9) && !at(-6.2, -4.2, 9.2, FRONT + 0.4, 6) && !at(YARD.x0, YARD.z0, YARD.x1, YARD.z1, 2.9) && !at(RIVAL_SHOP.x0, RIVAL_SHOP.z0, RIVAL_SHOP.x1, RIVAL_SHOP.z1 + 0.6, 12)) left.push(all[i], all[i + 1], all[i + 2])
    }
    return out.setIndex(left)
  }
  TREES.forEach(({ at: [x, z], h }, i) => {
    const at = spot(x, 0, z, i * 1.9, h / 4.6), n = i % 3, season: ('spring' | 'summer' | 'autumn')[] = ['spring', 'summer', 'autumn']
    only(still(cut(model('trees', `broad${n}`), at), outside, scene, false, at), rich); only(still(cut(model('trees', `broad${n}@low`), at), caster, scene, true, at), rich); only(still(cut(model('trees', `broad${n}@low`), at), outside, scene, false, at), low)
    only(still(cut(rounded(raw('trees', `leaves_broad${n}`), 3.6, 1), at), crown, scene, false, at), { rich: true, season }); only(still(cut(raw('trees', `leaves_broad${n}@low`), at), veil, scene, true, at), { rich: true, season }); only(still(cut(rounded(raw('trees', `leaves_broad${n}@low`), 3.6, 1), at), crown, scene, false, at), { rich: false, season })
  })
  undergrowth(scene)

  // Lanterns on posts, on the wall and over the counter. The strong light comes from lights.ts.
  const body = lantern(), fire = flame(), halo = glow(), shine = (at: Vector3, size: number, opacity: number, to: Object3D) => { const h = new Sprite(new SpriteMaterial({ map: halo, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity })); h.position.copy(at); h.scale.setScalar(size); to.add(h) }
  for (const x of [-6.4, 6.2]) three('town-walls', 'post', street, spot(x, 0, FRONT + 4.95, Math.PI / 2))
  for (const v of Object.values(LENT)) {
    const f = new Mesh(fire, new MeshBasicMaterial({ color: '#ffd08a' })), l = new Mesh(body, outside)
    for (const o of [f, l]) o.position.set(...v)
    f.scale.setScalar(0.9)
    market.add(f, l)
    shine(new Vector3(...v), 1.3, 0.55, market)
    if (v[2] > FRONT + 4) three('town-walls', 'post', market, spot(v[0], 0, FRONT + 4.95, Math.PI / 2))
    else { const top = v[2] > FRONT ? 3.5 : 3.3, cord = new Mesh(new BoxGeometry(0.014, top - v[1] - 0.17, 0.014), new MeshStandardMaterial({ color: '#1d1a19', roughness: 0.7 })); cord.position.set(v[0], (top + v[1] + 0.17) / 2, v[2]); market.add(cord) }
  }
  for (const v of lanterns) shine(v, 1.1, 0.42, street)
  lit(lanterns, 2.6)

  // The market is kept apart, so that indoors none of it is drawn.
  three('town-rival', 'rival', market); three('town-walls', 'market', market)
  only(still(model('town-rival', 'snow_rival'), outside, market, false), snowy)
  window('town-rival', 'rival', new Matrix4())
  street.add(new Mesh(mergeGeometries(glass), panes))
  const dome = sky()
  scene.add(only(street, { at: 'street' }), market, dome)
  return { chimneys, market, dome, flicker: passes }
}

/** Grass, weeds, shrubs and stones: at the feet of walls and fences, under the trees and over the open ground. */
function undergrowth(scene: Scene): void {
  type Kind = 'tuft' | 'reed' | 'weed' | 'shrub' | 'stone'
  const all: Record<Kind, Matrix4[]> = { tuft: [], reed: [], weed: [], shrub: [], stone: [] }
  let n = 0
  const put = (k: Kind, x: number, z: number, size = 1) => { n++; all[k].push(spot(x, -0.015 + hill(x, z), z, n * 2.4, size * (0.75 + even(n, 0.41) * 0.6))) }
  /** Along the foot of a wall, thick in some places and thin in others. */
  const foot = (x0: number, z0: number, x1: number, z1: number, each: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0), count = Math.round(long * each)
    for (let i = 0; i < count; i++) { const t = even(i + 1), at = t * long; if (Math.sin(at * 1.7 + x0) + Math.sin(at * 0.6 + z0) < -0.25) continue; const off = (even(i, 0.755) - 0.5) * 0.14; put(i % 9 === 0 ? 'weed' : i % 5 === 0 ? 'reed' : i % 23 === 7 ? 'stone' : 'tuft', x0 + (x1 - x0) * t + (x0 === x1 ? off : 0), z0 + (z1 - z0) * t + (x0 === x1 ? 0 : off), 0.72) }
  }
  foot(-8.9, FRONT + 4.28, 0.9, FRONT + 4.28, 9); foot(6, FRONT + 4.28, 29.3, FRONT + 4.28, 7); foot(-24, FRONT + 4.74, 34, FRONT + 4.74, 8); foot(-8.8, FRONT + 0.22, -6.3, FRONT + 0.22, 9); foot(-5.7, FRONT + 0.2, -3.2, FRONT + 0.2, 6); foot(-0.7, FRONT + 0.2, 8.8, FRONT + 0.2, 4)
  foot(9.4, SETBACK + 0.24, 14.7, SETBACK + 0.24, 16); foot(23.4, SETBACK + 0.24, 29.3, SETBACK + 0.24, 16); foot(14.72, SETBACK + 0.2, 14.72, FRONT, 9); foot(23.28, SETBACK + 0.2, 23.28, FRONT, 9); foot(29.24, SETBACK + 0.2, 29.24, FRONT + 4.2, 10); foot(9.3, SETBACK + 0.2, 9.3, FRONT, 9); foot(15.1, FRONT + 0.24, 16.7, FRONT + 0.24, 5); foot(21.8, FRONT + 0.24, 23, FRONT + 0.24, 6)
  foot(1.3, -9.75, 8.8, -9.75, 12); foot(8.76, -9.7, 8.76, -4.3, 11); foot(1.3, -9.6, 1.3, -7.5, 9)
  HOUSES.forEach(([back], i) => foot(-22.4 + i * 5.9, FRONT + 6.9 + back, -17.6 + i * 5.9, FRONT + 6.9 + back, 5))
  for (let i = 0; i < 1500; i++) { const x = -26 + even(i) * 66, z = -21 + even(i, 0.7548) * 27; if ((x > -12.5 && x < 9.3 && z > -10.2) || (x > 9 && x < 30 && z > SETBACK - 0.2) || (x > 14.7 && x < 23.3 && z > 2.3)) continue; put(i % 61 === 0 ? 'shrub' : i % 11 === 0 ? 'weed' : i % 4 === 0 ? 'reed' : i % 47 === 3 ? 'stone' : 'tuft', x, z, 1.35) }
  for (const [x, z] of [[9.9, 4.2], [11.4, 3.9], [13.6, 4], [24.6, 4.1], [26, 3.7], [28.4, 4.2], [-10.7, 10.2], [-10.8, 8.3], [30.3, 7.6], [30.6, 10], [-12.9, -3.2], [9.7, -5.6], [9.8, -8.3], [4.2, -10.8], [6.6, -10.9]]) put('shrub', x, z, 1.15)
  const hue = (i: number) => new Color().setHSL(0.2 + even(i, 0.37) * 0.08, 0.35, 0.42 + even(i, 0.71) * 0.24).multiplyScalar(1.7), part = (l: Matrix4[], k: number, of: number) => l.filter((_, i) => i % of === k), up = (node: string) => rounded(raw('trees', node), -0.6, 1)
  for (const i of [0, 1, 2]) {
    scene.add(only(many(up(`leaves_tuft${i}`), herbs, part(all.tuft, i, 3), false, hue), { rich: true }), many(model('trees', `shrub${i}`), outside, part(all.shrub, i, 3)))
    scene.add(only(many(rounded(raw('trees', `leaves_shrub${i}`), 0.4, 1), crown, part(all.shrub, i, 3)), { season: ['spring', 'summer', 'autumn'] }))
  }
  scene.add(many(up('leaves_reed'), herbs, all.reed, false, i => hue(i).multiplyScalar(0.9)), many(up('leaves_weed'), herbs, all.weed, false, i => hue(i).multiplyScalar(0.8)))
  for (const i of [0, 1, 2, 3]) scene.add(many(model('trees', `stone${i}`), outside, part(all.stone, i, 4)))
}
