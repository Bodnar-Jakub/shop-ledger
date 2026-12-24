import { BoxGeometry, BufferAttribute, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Matrix4, Euler, Quaternion, SphereGeometry, TorusGeometry, Vector3, LatheGeometry, Vector2, MeshStandardMaterial } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { byId } from '../sim/catalog'
import type { StandKind } from '../sim/stands'

type V = [number, number, number]
/** One coloured piece of a model: shape, colour, position, rotation, and how much it shines by itself. */
export type Part = [BufferGeometry, string, V, V?, number?]
/** Edges are cut a little, so they catch the light. Tiny boxes stay plain. */
export function box(x: number, y: number, z: number): BufferGeometry {
  const least = Math.min(x, y, z)
  return least < 0.028 ? new BoxGeometry(x, y, z) : new RoundedBoxGeometry(x, y, z, 1, Math.min(0.022, least * 0.24))
}
/** A shape turned on a wheel, from [radius, height] pairs. `flat` squeezes it front to back. */
export const turned = (points: [number, number][], n = 16, flat = 1): BufferGeometry => new LatheGeometry(points.map(p => new Vector2(...p)), n).scale(1, 1, flat)
export const oval = (x: number, y: number, z: number, n = 14): BufferGeometry => new SphereGeometry(1, n, Math.max(7, n - 4)).scale(x, y, z)
export const tube = (r0: number, r1: number, h: number, n = 10) => new CylinderGeometry(r0, r1, h, n)
export const ball = (r: number, n = 10) => new SphereGeometry(r, n, Math.max(6, n - 2))
export const cone = (r: number, h: number, n = 10) => new ConeGeometry(r, h, n)
export const rock = (r: number) => new IcosahedronGeometry(r, 0)
export const ring = (r: number, t: number) => new TorusGeometry(r, t, 6, 14)

const METALS = new Set(['#b9c2c9', '#7d858b', '#d9a441', '#828b92', '#c3ccd4', '#dfe7ec', '#dfe6ec', '#8b949b', '#9aa4ab', '#c9d2d8', '#2b2420', '#2d2f33', '#3d4046'])
const GLOWS: Record<string, number> = { '#ffb347': 3.2, '#8fd0ff': 0.7, '#ffe07a': 0.9, '#a9c8ff': 0.5, '#6fc7ff': 0.6 }

/** One material for every model: colours come from the shape, with grain, metal and glow worked out as it is drawn. */
const made: MeshStandardMaterial[] = []
/** Leaves out the fine grain, for slow graphics. */
export function plain(on: boolean): void { for (const m of made) { if (on) m.defines!.PLAIN = ''; else delete m.defines!.PLAIN; m.needsUpdate = true } }
export function surfaces(grain: number): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })
  m.defines = { ...m.defines, GRAIN: grain.toFixed(2) }
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 surf; varying vec2 vSurf; varying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vSpot = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vSurf; varying vec3 vSpot; float vGrain;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float smooth3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef PLAIN\nvGrain = 0.5;\n#else\nvec3 at3 = vSpot + 40.0; vGrain = smooth3(at3 * vec3(5.0, 3.0, 5.0)) * 0.5 + smooth3(at3 * vec3(46.0, 9.0, 38.0)) * 0.5;\n#endif\ndiffuseColor.rgb *= 1.0 + (vGrain - 0.5) * 2.0 * GRAIN * (1.0 - vSurf.x * 0.5);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + (0.5 - vGrain) * 0.35, 0.28 + vGrain * 0.2, vSurf.x);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vSurf.x * 0.85;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSurf.y;')
  }
  made.push(m)
  return m
}

/** Joins pieces into one shape with colours baked in, so each model is a single draw. */
export function build(parts: Part[]): BufferGeometry {
  const c = new Color(), m = new Matrix4(), q = new Quaternion(), one = new Vector3(1, 1, 1)
  const all = parts.map(([shape, color, at, turn = [0, 0, 0], own = GLOWS[color] ?? 0]) => {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.applyMatrix4(m.compose(new Vector3(...at), q.setFromEuler(new Euler(...turn)), one))
    g.deleteAttribute('uv')
    c.set(color)
    const n = g.getAttribute('position').count, a = new Float32Array(n * 3)
    // A shape may bring its own light and dark, such as strands of hair or a blush.
    const own3 = g.getAttribute('color')
    for (let i = 0; i < n; i++) a.set(own3 ? [c.r * own3.getX(i), c.g * own3.getY(i), c.b * own3.getZ(i)] : [c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new BufferAttribute(a, 3))
    const metal = METALS.has(color) ? 1 : 0, surf = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) surf.set([metal, own], i * 2)
    g.setAttribute('surf', new BufferAttribute(surf, 2))
    return g
  })
  const g = mergeGeometries(all)
  g.computeBoundingSphere()
  return g
}

const WOOD = '#7a4f2c', DARK = '#4a3020', STEEL = '#b9c2c9', IRON = '#7d858b', GOLD = '#d9a441', LEATHER = '#8a5a34'
const bottle = (liquid: string, tall = 1): Part[] => [[turned([[0.001, -0.06 * tall], [0.05, -0.06 * tall], [0.058, -0.045 * tall], [0.055, 0.01], [0.032, 0.06 * tall], [0.001, 0.06 * tall]], 12), liquid, [0, 0.06 * tall, 0], undefined, 0.22], [tube(0.018, 0.03, 0.05, 8), '#cfe3df', [0, 0.12 * tall + 0.025, 0]], [tube(0.022, 0.02, 0.025, 7), WOOD, [0, 0.12 * tall + 0.06, 0]]]
const blade = (h: number, w: number, metal: string, grip = LEATHER): Part[] => [[box(w, h, 0.012), metal, [0, 0.1 + h / 2, 0]], [cone(w * 0.6, 0.05, 4), metal, [0, 0.125 + h, 0]], [box(w * 3.2, 0.02, 0.03), GOLD, [0, 0.1, 0]], [tube(0.012, 0.012, 0.09, 6), grip, [0, 0.05, 0]]]
const pole = (h: number, head: Part[]): Part[] => [[tube(0.012, 0.012, h, 6), WOOD, [0, h / 2, 0]], ...head]
const lump = (color: string, n = 3): Part[] => Array.from({ length: n }, (_, i): Part => [rock(0.05), color, [(i - (n - 1) / 2) * 0.06, 0.045 + (i % 2) * 0.03, (i % 2) * 0.03]])
const bar = (color: string): Part[] => [[box(0.07, 0.04, 0.16), color, [0, 0.02, 0]], [box(0.05, 0.035, 0.14), color, [0, 0.055, 0]]]
const cask = (color: string): Part[] => [[tube(0.06, 0.06, 0.15), color, [0, 0.075, 0]], [ring(0.061, 0.006), IRON, [0, 0.03, 0], [1.57, 0, 0]], [ring(0.061, 0.006), IRON, [0, 0.12, 0], [1.57, 0, 0]]]
const shield = (color: string, r = 0.1): Part[] => [[tube(r, r, 0.02, 14), color, [0, r, 0], [1.4, 0, 0]], [ball(0.03, 8), STEEL, [0, r, 0.02]], [ring(r, 0.008), IRON, [0, r, 0], [-0.17, 0, 0]]]

const INKY = '#17110d'
const vest = (color: string, trim: string, metal = false): Part[] => [
  [turned([[0.001, 0], [0.072, 0], [0.076, 0.01], [0.062, 0.05], [0.074, 0.12], [0.07, 0.16], [0.04, 0.185], [0.03, 0.18]], 16, 0.62), color, [0, 0, 0]], [turned([[0.066, 0.036], [0.069, 0.04], [0.067, 0.056], [0.062, 0.058]], 16, 0.66), metal ? LEATHER : trim, [0, 0, 0]],
  [turned([[0.032, 0.172], [0.043, 0.176], [0.038, 0.196], [0.03, 0.196]], 14, 0.7), trim, [0, 0, 0]], ...[-1, 1].map((i): Part => [oval(0.034, 0.026, 0.034, 10), color, [i * 0.074, 0.156, 0]]),
]
const FLASKS: ((c: string) => Part[])[] = [
  c => bottle(c, 1.15),
  c => [[ball(0.058, 14), c, [0, 0.058, 0], undefined, 0.22], [tube(0.017, 0.022, 0.07, 10), '#cfe3df', [0, 0.135, 0]], [tube(0.022, 0.018, 0.026, 8), WOOD, [0, 0.178, 0]], [ring(0.024, 0.005), '#c8ab74', [0, 0.112, 0], [1.57, 0, 0]]],
  c => [[box(0.075, 0.11, 0.055), c, [0, 0.055, 0], undefined, 0.22], [tube(0.02, 0.028, 0.03, 10), '#cfe3df', [0, 0.123, 0]], [tube(0.026, 0.022, 0.028, 8), WOOD, [0, 0.15, 0]], [box(0.05, 0.05, 0.006), '#d8c493', [0, 0.055, 0.028]]],
  c => [[turned([[0.001, 0], [0.034, 0], [0.036, 0.01], [0.034, 0.14], [0.018, 0.165], [0.001, 0.165]], 12), c, [0, 0, 0], undefined, 0.22], [tube(0.015, 0.017, 0.03, 9), '#cfe3df', [0, 0.18, 0]], [ball(0.02, 9), GOLD, [0, 0.205, 0]]],
]
const SHAPES: Record<string, () => Part[]> = {
  bread: () => [[ball(0.07), '#c98a45', [-0.035, 0.05, 0]], [ball(0.075), '#d79a52', [0.03, 0.055, 0]], [box(0.05, 0.012, 0.02), '#f0cf94', [0.02, 0.125, 0], [0, 0.6, 0]]],
  apples: () => [[ball(0.045), '#b3372e', [-0.04, 0.045, 0]], [ball(0.045), '#c4483a', [0.04, 0.045, 0.02]], [ball(0.045), '#8f9f3a', [0, 0.11, 0]]],
  cheese: () => [[tube(0.085, 0.085, 0.07, 14), '#e3b445', [0, 0.035, 0]], [box(0.05, 0.05, 0.05), '#f3d98a', [0.05, 0.06, 0.05], [0, 0.7, 0]]],
  honey: () => [[tube(0.05, 0.045, 0.1), '#d98a1e', [0, 0.05, 0]], [tube(0.055, 0.055, 0.02), '#efe2c0', [0, 0.11, 0]]],
  trail_rations: () => [[box(0.13, 0.08, 0.09), '#a88a5c', [0, 0.04, 0]], [box(0.015, 0.085, 0.095), DARK, [0, 0.042, 0]]],
  herbs: () => [...Array.from({ length: 14 }, (_, k): Part => { const a = k * 2.4, o = 0.01 + (k % 4) * 0.013; return [oval(0.017, 0.048, 0.008, 6), ['#4c7a3c', '#5f9149', '#3f6a38'][k % 3], [Math.cos(a) * o, 0.1 + (k % 5) * 0.018, Math.sin(a) * o], [Math.sin(a) * 0.5, a, -Math.cos(a) * 0.5]] }), [tube(0.014, 0.022, 0.08, 8), '#4c6a34', [0, 0.04, 0]], [tube(0.024, 0.024, 0.018), '#cbb27a', [0, 0.055, 0]]],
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
  war_axe: () => pole(0.24, [[tube(0.075, 0.075, 0.012, 14).scale(0.62, 1, 0.8), STEEL, [0.048, 0.2, 0], [1.57, 0, 0]], [cone(0.022, 0.06, 5), IRON, [-0.036, 0.2, 0], [0, 0, 1.57]], [tube(0.02, 0.02, 0.05, 8), IRON, [0, 0.2, 0]]]),
  mace: () => pole(0.2, [[ball(0.036, 10), IRON, [0, 0.22, 0]], ...Array.from({ length: 6 }, (_, i): Part => [cone(0.012, 0.035, 5), STEEL, [Math.cos(i * 1.047) * 0.042, 0.22, Math.sin(i * 1.047) * 0.042], [0, -i * 1.047, -1.57]]), [cone(0.012, 0.035, 5), STEEL, [0, 0.27, 0]], [tube(0.016, 0.016, 0.03, 8), IRON, [0, 0.18, 0]]]),
  cap: () => [[new SphereGeometry(0.08, 12, 6, 0, 6.3, 0, 1.57), LEATHER, [0, 0.02, 0]], [tube(0.088, 0.088, 0.022, 14), DARK, [0, 0.011, 0]]],
  steel_helm: () => [[new SphereGeometry(0.08, 12, 6, 0, 6.3, 0, 1.57), STEEL, [0, 0.05, 0]], [tube(0.08, 0.08, 0.05, 12), IRON, [0, 0.025, 0]], [box(0.014, 0.06, 0.02), GOLD, [0, 0.05, 0.08]]],
  gloves: () => [-1, 1].map((i): Part => [box(0.05, 0.03, 0.12), i < 0 ? '#9b6a3e' : '#8d5f37', [i * 0.035, 0.016, 0], [0, i * 0.2, 0]]),
  boots: () => [-1, 1].flatMap((i): Part[] => [[tube(0.03, 0.032, 0.1, 8), DARK, [i * 0.04, 0.07, -0.02]], [box(0.05, 0.035, 0.11), '#5c3b25', [i * 0.04, 0.018, 0.015]]]),
  buckler: () => shield(WOOD), kite_shield: () => [[box(0.15, 0.17, 0.02), '#8c2f2b', [0, 0.14, 0], [-0.17, 0, 0]], [cone(0.105, 0.09, 4), '#8c2f2b', [0, 0.03, 0.01], [3.14, 0.785, 0]], [box(0.02, 0.17, 0.028), GOLD, [0, 0.14, 0], [-0.17, 0, 0]]],
  coal: () => lump('#26262b'), moonstone: () => lump('#a9c8ff', 2), iron: () => bar('#828b92'), steel: () => bar('#c3ccd4'),
  leather_vest: () => vest(LEATHER, DARK), chainmail: () => vest('#8b949b', '#7d858b', true), plate: () => [...vest('#c3ccd4', GOLD, true), [box(0.012, 0.13, 0.02), GOLD, [0, 0.11, 0.052]]],
  wardcloak: () => [[turned([[0.09, 0], [0.095, 0.01], [0.06, 0.12], [0.045, 0.19], [0.03, 0.2]], 14, 0.55), '#2f3f6e', [0, 0, 0]], [turned([[0.046, 0.175], [0.058, 0.18], [0.05, 0.215], [0.03, 0.22]], 14, 0.65), '#b9a45a', [0, 0, 0]], [rock(0.014), '#8fd0ff', [0, 0.18, 0.036]], ...[-1, 0, 1].map((i): Part => [box(0.006, 0.09, 0.004), '#b9a45a', [i * 0.035, 0.06, 0.046 - Math.abs(i) * 0.006], [-0.2, 0, i * 0.15]])],
  smoked_fish: () => [0, 1].flatMap((i): Part[] => [[oval(0.022, 0.03, 0.095, 10), ['#9a6b3a', '#875a30'][i], [i * 0.05 - 0.025, 0.032, 0]], [cone(0.03, 0.05, 4), '#7a4f2a', [i * 0.05 - 0.025, 0.032, -0.11], [1.57, 0, 0]], [ball(0.005, 5), '#17110d', [i * 0.05 - 0.006, 0.04, 0.07]]]),
  salted_beef: () => [[oval(0.075, 0.05, 0.06, 12), '#8a3b30', [0, 0.05, 0]], [oval(0.077, 0.02, 0.05, 12), '#d8b9a0', [0, 0.085, -0.005]], [tube(0.014, 0.014, 0.1, 8), '#efe6d2', [0.09, 0.05, 0], [0, 0, 1.57]], [ball(0.02, 8), '#efe6d2', [0.14, 0.05, 0]]],
  feast_basket: () => [[turned([[0.001, 0], [0.065, 0], [0.09, 0.07], [0.082, 0.072], [0.06, 0.012]], 14), '#8f6a3a', [0, 0, 0]], [new TorusGeometry(0.08, 0.007, 6, 14, 3.14), '#7a5830', [0, 0.07, 0]], [oval(0.05, 0.03, 0.035), '#c98a45', [-0.025, 0.085, 0.01], [0, 0.5, 0.2]], [ball(0.028, 8), '#b3372e', [0.04, 0.085, 0.025]], [ball(0.024, 8), '#6b2a5a', [0.035, 0.085, -0.03]], [box(0.05, 0.035, 0.04), '#e3b445', [-0.02, 0.09, -0.04]]],
  old_map: () => [[tube(0.022, 0.022, 0.2, 10), '#d8c493', [0, 0.024, 0], [1.57, 0, 0.3]], [tube(0.024, 0.024, 0.02, 10), '#8c2f2b', [0, 0.024, 0], [1.57, 0, 0.3]], [box(0.14, 0.004, 0.17), '#cbb57e', [0.01, 0.003, 0], [0, 0.4, 0]], [box(0.05, 0.002, 0.006), '#8c2f2b', [0.05, 0.006, 0.05], [0, 0.9, 0]]],
  music_box: () => [[box(0.13, 0.07, 0.1), '#5b2f22', [0, 0.035, 0]], [box(0.135, 0.012, 0.1), '#74402c', [0, 0.105, -0.045], [1.2, 0, 0]], [box(0.11, 0.004, 0.08), '#6b2634', [0, 0.072, 0]], [tube(0.014, 0.014, 0.08, 10), GOLD, [-0.015, 0.082, 0], [0, 0, 1.57]], [cone(0.018, 0.05, 8), '#e6d9e8', [0.04, 0.1, 0.01]], [ball(0.01, 8), '#e2bb96', [0.04, 0.13, 0.01]], [tube(0.004, 0.004, 0.04, 6), GOLD, [0.08, 0.035, 0], [0, 0, 1.57]]],
  carved_idol: () => [[tube(0.045, 0.055, 0.03, 8), '#4b463f', [0, 0.015, 0]], [box(0.06, 0.09, 0.05), '#8a7f68', [0, 0.075, 0]], [box(0.075, 0.07, 0.06), '#978b72', [0, 0.155, 0]], ...[-1, 1].flatMap((i): Part[] => [[box(0.02, 0.012, 0.006), '#ffb347', [i * 0.018, 0.165, 0.031], undefined, 0.8], [box(0.02, 0.06, 0.03), '#7a705b', [i * 0.04, 0.08, 0.015]]]), [box(0.035, 0.01, 0.006), INKY, [0, 0.136, 0.031]]],
  spyglass: () => [[tube(0.026, 0.022, 0.09, 12), LEATHER, [0, 0.03, 0.055], [1.4, 0, 0]], [tube(0.019, 0.017, 0.08, 12), GOLD, [0, 0.04, -0.025], [1.4, 0, 0]], [tube(0.014, 0.013, 0.05, 12), GOLD, [0, 0.05, -0.085], [1.4, 0, 0]], [tube(0.029, 0.029, 0.012, 12), GOLD, [0, 0.023, 0.1], [1.4, 0, 0]], [tube(0.022, 0.022, 0.003, 12), '#6fc7ff', [0, 0.022, 0.107], [1.4, 0, 0]]],
  star_chart: () => [[box(0.17, 0.17, 0.008), '#1d2a4c', [0, 0.095, 0], [-0.17, 0, 0]], ...[-1, 1].map((i): Part => [tube(0.01, 0.01, 0.19, 8), GOLD, [0, 0.095 + i * 0.086, -i * 0.015], [0, 0, 1.57]]), ...[[-0.05, 0.05], [0.02, 0.07], [0.055, 0.12], [-0.02, 0.13], [-0.06, 0.1], [0.03, 0.04]].map(([x, y]): Part => [ball(0.006, 6), '#ffe07a', [x, y, 0.02 - (y - 0.03) * 0.17]])],
  jade_mask: () => [[oval(0.065, 0.085, 0.03), '#3f8f68', [0, 0.095, 0], [-0.17, 0, 0]], [cone(0.014, 0.04, 5), '#57a87e', [0, 0.09, 0.034], [-0.2, 0, 0]], ...[-1, 1].flatMap((i): Part[] => [[oval(0.016, 0.009, 0.008), INKY, [i * 0.026, 0.112, 0.026]], [box(0.035, 0.01, 0.012), GOLD, [i * 0.027, 0.13, 0.022], [0, 0, i * 0.2]], [oval(0.012, 0.024, 0.01), GOLD, [i * 0.066, 0.085, 0]]]), [oval(0.02, 0.008, 0.008), INKY, [0, 0.055, 0.03]], [cone(0.03, 0.05, 5), GOLD, [0, 0.185, -0.012]]],
  dragon_scale: () => [[oval(0.07, 0.095, 0.018, 12), '#7d1f2c', [0, 0.095, 0], [-0.2, 0, 0]], [oval(0.045, 0.07, 0.018, 12), '#b23a35', [0, 0.085, 0.008], [-0.2, 0, 0], 0.25], [box(0.006, 0.13, 0.01), '#e8804a', [0, 0.09, 0.026], [-0.2, 0, 0], 0.6]],
  crown_shard: () => [[new TorusGeometry(0.07, 0.012, 7, 16, 3.9), GOLD, [0, 0.03, 0], [1.57, 0, 0.6]], ...[0.9, 1.7, 2.5, 3.3].flatMap((a): Part[] => { const x = Math.cos(a + 0.4) * 0.07, z = Math.sin(a + 0.4) * 0.07; return [[cone(0.02, 0.08, 4), GOLD, [x, 0.075, z]], [rock(0.013), a > 2 ? '#c43b4a' : '#6fc7ff', [x, 0.118, z], undefined, 0.6]] })],
  ale: () => cask('#8a5529'), spiced_wine: () => cask('#6b2634'),
  silver_ring: () => [[ring(0.045, 0.012), '#dfe6ec', [0, 0.057, 0]], [rock(0.018), '#6fc7ff', [0, 0.115, 0]]], lucky_coin: () => [[tube(0.05, 0.05, 0.012, 16), GOLD, [0, 0.05, 0], [1.4, 0, 0]]],
}
const LIQUIDS: Record<string, string> = { salve: '#7fb069', antidote: '#4fae9b', healing: '#c43b4a' }
function parts(id: string): Part[] {
  if (SHAPES[id]) return SHAPES[id]()
  const { category } = byId(id)
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360
  if (category === 'potions') return FLASKS[h % 4](LIQUIDS[id] ?? `hsl(${h}, 55%, 42%)`)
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
export const BOARDS = [0.32, 0.98, 1.64]
/** Boards, frame, trim and back of each kind of furniture. */
const WOODS: Record<StandKind, [string, string, string, string[]]> = {
  plain: ['#704a29', '#5d3d22', '#8a5f35', ['#3f2917', '#38240f', '#452d1a']],
  arms: ['#4a3324', '#2f3338', '#7d858b', ['#3a1d1b', '#331917', '#41211e']],
  potions: ['#3f5247', '#2c3d35', '#6f8f79', ['#1d2c28', '#1a2723', '#213230']],
  food: ['#94683a', '#7a5229', '#b98a4e', ['#6b4a28', '#614223', '#75522d']],
  bins: ['#5f5446', '#4a4035', '#857660', ['#38312a', '#322b25', '#3e3730']],
  case: ['#4a2130', '#35161f', GOLD, ['#23344f', '#1f2e46', '#273a57']],
}
/** What stands on top or in front, so that each kind is known from across the room. */
const SIGNS: Record<StandKind, () => Part[]> = {
  plain: () => [],
  arms: () => [
    ...[-1, 1].flatMap((i): Part[] => [[box(0.05, 0.62, 0.02), '#c9d2d8', [i * 0.04, 2.62, 0.2 + i * 0.012], [0, 0, i * 0.9]], [box(0.17, 0.03, 0.035), GOLD, [i * 0.23, 2.47, 0.2 + i * 0.012], [0, 0, i * 0.9]]]),
    [tube(0.17, 0.17, 0.04, 16), '#6e1f24', [0, 2.62, 0.24], [Math.PI / 2, 0, 0]], [ball(0.05, 10), '#7d858b', [0, 2.62, 0.26]],
  ],
  potions: () => [
    [turned([[0.001, 0], [0.13, 0.01], [0.16, 0.1], [0.12, 0.2], [0.045, 0.26], [0.045, 0.34], [0.06, 0.35], [0.001, 0.36]]), '#5fbf8f', [0, 2.38, 0.1], undefined, 0.35], [tube(0.035, 0.04, 0.06), '#8a5f35', [0, 2.76, 0.1]],
    ...[-1.2, 1.2].flatMap((x): Part[] => [[ball(0.07, 10), GOLD, [x, 2.42, 0.2]]]),
  ],
  food: () => [
    // A striped awning over the front.
    ...Array.from({ length: 10 }, (_, i): Part => [box(0.262, 0.03, 0.62), i % 2 ? '#e2d3b0' : '#9c3a2c', [-1.18 + i * 0.262, 2.48, 0.42], [0.42, 0, 0]]),
    ...Array.from({ length: 10 }, (_, i): Part => [box(0.255, 0.11, 0.02), i % 2 ? '#e2d3b0' : '#9c3a2c', [-1.18 + i * 0.262, 2.31, 0.7]]),
  ],
  bins: () => [
    // High fronts, so loose stuff stays in.
    ...BOARDS.flatMap((y): Part[] => [[box(2.36, 0.15, 0.03), '#6d6150', [0, y + 0.06, 0.345]], [box(2.36, 0.02, 0.036), '#8b949b', [0, y + 0.135, 0.346]]]),
    ...[-0.3, 0, 0.3].map((x, i): Part => [rock(0.13), ['#7d858b', '#54504a', '#828b92'][i], [x, 2.46, 0.05], [i, i * 2, 0]]),
  ],
  case: () => [
    ...[-1.18, 1.18].flatMap((x): Part[] => [[box(0.03, 2.2, 0.03), GOLD, [x, 1.15, 0.325]], [turned([[0.001, 0], [0.07, 0], [0.04, 0.05], [0.07, 0.12], [0.001, 0.2]]), GOLD, [x, 2.38, 0.2]]]),
    [box(0.9, 0.14, 0.05), '#35161f', [0, 2.45, 0.28]], [box(0.78, 0.025, 0.06), '#a87b30', [0, 2.45, 0.28]], [ball(0.07, 12), '#4f93a8', [0, 2.57, 0.28]],
  ],
}
/** Furniture facing +z: three boards of two or three places each. */
export function stand(kind: StandKind, wide: boolean): BufferGeometry {
  const [board, frame, trim, back] = WOODS[kind]
  return build([
    ...Array.from({ length: 8 }, (_, i): Part => [box(0.29, 2.2, 0.04), back[i % 3], [-1.05 + i * 0.3, 1.1, -0.32]]),
    ...(wide ? [-1.18, -0.395, 0.395, 1.18] : [-1.18, 0, 1.18]).map((x): Part => [box(wide ? 0.05 : 0.07, 2.25, 0.62), frame, [x, 1.12, 0]]),
    ...[...BOARDS, 2.24].map((y): Part => [box(2.4, 0.05, 0.66), board, [0, y - 0.025, 0]]),
    ...BOARDS.map((y): Part => [box(2.36, 0.05, 0.035), trim, [0, y - 0.03, 0.33]]),
    [box(2.4, 0.26, 0.6), kind === 'plain' ? '#4b301b' : frame, [0, 0.13, 0]], [box(2.56, 0.09, 0.74), kind === 'plain' ? '#7c5330' : board, [0, 2.29, 0]], [box(2.5, 0.05, 0.7), frame, [0, 2.35, 0]], [box(2.5, 0.09, 0.68), back[0], [0, 0.045, 0]],
    ...[-1.18, 1.18].flatMap((x): Part[] => [0.7, 1.4, 2.05].map((y): Part => [ball(0.018, 6), IRON, [x, y, 0.315]])),
    ...SIGNS[kind](),
  ])
}
/** Where a place is on its board. The first six keep their order when a third column is added. */
export const spotOf = (place: number, wide: boolean) => ({ x: wide ? [-0.787, 0, 0.787][place < 6 ? place % 2 : 2] : place % 2 ? 0.59 : -0.59, row: [1, 2, 0][place < 6 ? Math.floor(place / 2) : place - 6] })
export const counter = () => build([
  [box(0.7, 0.9, 3.1), '#4b301b', [0, 0.49, 0]], [box(0.94, 0.07, 3.32), '#8a5c32', [0, 1.01, 0]], [box(0.84, 0.05, 3.2), '#6b4728', [0, 0.95, 0]], [box(0.78, 0.12, 3.18), '#3a2514', [0, 0.06, 0]],
  ...[-1, 1].flatMap((side): Part[] => [-1.16, -0.39, 0.39, 1.16].flatMap((z): Part[] => [[box(0.035, 0.66, 0.66), '#6b4728', [side * 0.36, 0.53, z]], [box(0.035, 0.48, 0.48), '#553720', [side * 0.375, 0.53, z]]])),
  ...[-1.55, -0.775, 0, 0.775, 1.55].map((z): Part => [box(0.76, 0.86, 0.07), '#5d3d22', [0, 0.5, z]]),
  [box(0.34, 0.05, 0.46), '#6e1f24', [0.1, 1.07, 1]], [box(0.3, 0.02, 0.42), '#a8977a', [0.1, 1.105, 1]], ...Array.from({ length: 7 }, (_, i): Part => [box(0.002 + ((i * 5) % 4) * 0.02 + 0.13, 0.003, 0.008), '#5a4a38', [0.09, 1.117, 0.86 + i * 0.045]]),
  [tube(0.03, 0.036, 0.06), '#22262e', [0.28, 1.075, 0.62]], [cone(0.014, 0.24, 5), '#e8e2d2', [0.3, 1.2, 0.62], [0.3, 0, -0.35]],
  [tube(0.1, 0.13, 0.04), GOLD, [0.05, 1.065, -0.9]], [tube(0.012, 0.012, 0.34, 6), GOLD, [0.05, 1.23, -0.9]], [box(0.02, 0.02, 0.42), GOLD, [0.05, 1.4, -0.9]], [ball(0.022, 8), GOLD, [0.05, 1.42, -0.9]],
  [turned([[0.02, 0], [0.07, 0.008], [0.095, 0.03], [0.088, 0.03], [0.02, 0.012]]), GOLD, [0.05, 1.24, -1.1]], [turned([[0.02, 0], [0.07, 0.008], [0.095, 0.03], [0.088, 0.03], [0.02, 0.012]]), GOLD, [0.05, 1.24, -0.7]],
  ...[-1.1, -0.7].flatMap((z): Part[] => [-1, 1].map((i): Part => [box(0.004, 0.15, 0.004), GOLD, [0.05, 1.325, z + i * 0.035], [i * 0.45, 0, 0]])),
  ...[[0.24, -0.45, 5], [0.17, -0.38, 3], [0.29, -0.36, 2]].flatMap(([x, z, n]): Part[] => Array.from({ length: n }, (_, i): Part => [tube(0.024, 0.024, 0.008, 12), GOLD, [x + ((i * 7) % 3) * 0.002, 1.05 + i * 0.0085, z]])),
])
export const rack = () => build([
  ...[-1.95, 0, 1.95].flatMap((x): Part[] => [[box(0.08, 2.3, 0.08), '#5d3d22', [x, 1.15, -0.34]], [box(0.08, 2.3, 0.08), '#5d3d22', [x, 1.15, 0.34]]]),
  ...[0.3, 0.98, 1.66, 2.3].map((y): Part => [box(4, 0.05, 0.78), '#6b4728', [0, y, 0]]),
  ...[[-1.4, 0.33, 0.5], [-0.7, 0.33, 0.4], [0.6, 0.33, 0.55], [1.5, 0.33, 0.45], [-1.3, 1.01, 0.4], [1, 1.01, 0.5]].map(([x, y, q], i): Part => [box(q, q * 0.75, 0.5), ['#8a6a3c', '#6f5a40', '#7a512b'][i % 3], [x, y + q * 0.375, 0]]),
  ...[[-0.5, 1.01], [1.6, 1.69], [-1.5, 1.69]].map(([x, y]): Part => [ball(0.2, 9), '#a08a63', [x, y + 0.16, 0]]),
])
export const barrel = () => build([[turned([[0.001, 0.72], [0.225, 0.72], [0.23, 0.77], [0.255, 0.77], [0.295, 0.55], [0.308, 0.385], [0.295, 0.22], [0.255, 0], [0.001, 0]].reverse() as [number, number][], 18), '#6f4827', [0, 0, 0]], ...[[0.06, 0.268], [0.2, 0.299], [0.57, 0.299], [0.71, 0.268]].map(([y, r]): Part => [tube(r, r, 0.045, 18), IRON, [0, y, 0]])])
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

export const chest = () => build([[box(0.9, 0.42, 0.55), '#5d3d22', [0, 0.23, 0]], [tube(0.275, 0.275, 0.9, 14), '#6b4728', [0, 0.44, 0], [0, 0, 1.57]], ...[-0.32, 0, 0.32].flatMap((x): Part[] => [[box(0.06, 0.44, 0.57), IRON, [x, 0.23, 0]], [tube(0.285, 0.285, 0.06, 14), IRON, [x, 0.44, 0], [0, 0, 1.57]]]), [box(0.12, 0.14, 0.04), GOLD, [0, 0.42, 0.29]]])
/** Bunches of herbs drying under a beam. */
export const drying = () => build(Array.from({ length: 6 }, (_, i): Part[] => { const x = -0.6 + i * 0.24, c = ['#4a5a30', '#5d6238', '#64495a', '#3f5230'][i % 4]; return [[box(0.006, 0.12, 0.006), '#c8ab74', [x, -0.06, 0]], ...Array.from({ length: 11 }, (_, k): Part => { const a = k * 2.4, out = 0.012 + (k % 4) * 0.014; return [oval(0.017, 0.06, 0.01, 6), c, [x + Math.cos(a) * out, -0.2 - (k % 5) * 0.032, Math.sin(a) * out], [Math.sin(a) * 0.4, a, Math.cos(a) * 0.4]] }), [tube(0.013, 0.018, 0.03, 8), '#c8ab74', [x, -0.13, 0]]] }).flat())
export const lamppost = () => build([[tube(0.05, 0.07, 2.7, 8), '#2b2420', [0, 1.35, 0]], [tube(0.13, 0.17, 0.2, 8), '#2b2420', [0, 0.1, 0]], [box(0.5, 0.05, 0.05), '#2b2420', [0.2, 2.62, 0]], [box(0.02, 0.18, 0.02), '#2b2420', [0.4, 2.52, 0]]])
export const pine = (h: number) => build([[tube(0.09, 0.14, h * 0.3, 7), '#2a1d14', [0, h * 0.15, 0]], ...[0, 1, 2, 3].map((i): Part => [cone(h * (0.25 - i * 0.05), h * 0.36, 8), ['#16241d', '#1a2a21'][i % 2], [0, h * (0.36 + i * 0.18), 0], [0, i * 0.5, 0]])])
/** A narrow timbered house, seen from the street. */
export const timbers = (w: number, h: number) => build([
  ...[0.03, 0.46, 0.985].map((y): Part => [box(w + 0.1, 0.17, 0.12), '#2a1c12', [0, y * h, 0]]), ...[-0.5, -0.17, 0.17, 0.5].map((x): Part => [box(0.15, h, 0.1), '#2a1c12', [x * w, h / 2, 0]]),
  ...[-1, 1].map((i): Part => [box(0.12, h * 0.6, 0.08), '#2a1c12', [i * 0.335 * w, h * 0.72, 0], [0, 0, i * 0.62]]),
  [box(0.95, 1.95, 0.1), '#3a2616', [-w * 0.335, 0.98, 0]], [ball(0.035, 7), GOLD, [-w * 0.335 + 0.34, 1, 0.07]],
])
/** Only the corners of a box, to mark what can be used. */
export function corners(k = 0.2): number[] {
  const out: number[] = []
  for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) out.push(x, y, z, x - Math.sign(x) * k, y, z, x, y, z, x, y - Math.sign(y) * k, z, x, y, z, x, y, z - Math.sign(z) * k)
  return out
}
