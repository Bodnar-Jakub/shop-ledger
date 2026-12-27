import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry as Lathe, Shape, SphereGeometry as Sphere, TorusGeometry as Torus, TubeGeometry, Vector2, Vector3 } from 'three'
import { WARES } from './wares'
import { ball, box, build, cone, detail, oval, type Part, ring, sides, tube, turned } from './models'

// The same shapes as three.js has, with fewer sides while rough models are built.
class LatheGeometry extends Lathe { constructor(points: Vector2[], n: number, from?: number, round?: number) { super(points, sides(n, 5), from, round) } }
class SphereGeometry extends Sphere { constructor(r: number, w: number, h: number, ...cut: number[]) { super(r, sides(w, 5), sides(h, 3), ...cut) } }
class TorusGeometry extends Torus { constructor(r: number, t: number, n: number, m: number, arc?: number) { super(r, t, sides(n, 3), sides(m), arc) } }

/** The goods that are made here; `wares.ts` holds the others. Each is about as large as a hand to a forearm, stands on y = 0 and faces +z. The pictures in the ledger are taken of these. */
type P2 = [number, number]
type P3 = [number, number, number]
const { cos, sin, PI, abs, max, min, floor } = Math
const WOOD = '#7a4f2c', DARK = '#4a3020', PALE = '#b78a55', STEEL = '#c3ccd4', BRIGHT = '#e6eef2', IRON = '#828b92', BLACK = '#3d4046', GOLD = '#d9a441', BRASS = '#b98836', LEATHER = '#8a5a34', TAN = '#a8764a', INK = '#17110d', CREAM = '#efe2c0', STRING = '#d6c08e'
/** How a surface shines: metal, and glass or polish without the look of metal. */
const METAL = 1, POLISH = -0.75, WET = -1

/** A flat outline given some thickness, with its edges cut. */
function slab(outline: P2[], thick: number, cut = 0.003, curve = 5): BufferGeometry {
  const s = new Shape(outline.map(p => new Vector2(...p)))
  return new ExtrudeGeometry(s, { depth: max(0.0005, thick - cut * 2), bevelEnabled: cut > 0, bevelThickness: cut, bevelSize: cut, bevelSegments: 1, curveSegments: sides(curve, 2) }).translate(0, 0, -thick / 2 + cut)
}
/** A bent rod through a few points. */
const wire = (points: P3[], r: number, n = 14, round = 6, closed = false): BufferGeometry => new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p)), closed), sides(n, 6), r, sides(round, 3), closed)
/** A blade with a ridge down the middle: half widths going up, ending in a point. */
function edge(levels: P2[], thick: number): BufferGeometry {
  const at: number[] = [], quad = (a: P3, b: P3, c: P3, d: P3) => at.push(...a, ...b, ...c, ...a, ...c, ...d)
  for (let i = 0; i < levels.length - 1; i++) {
    const [w, y] = levels[i], [v, z] = levels[i + 1], t = thick * min(1, w / levels[0][0] + 0.25) * (w ? 1 : 0), u = thick * min(1, v / levels[0][0] + 0.25) * (v ? 1 : 0)
    quad([0, y, t], [w, y, 0], [v, z, 0], [0, z, u]); quad([-w, y, 0], [0, y, t], [0, z, u], [-v, z, 0])
    quad([w, y, 0], [0, y, -t], [0, z, -u], [v, z, 0]); quad([0, y, -t], [-w, y, 0], [-v, z, 0], [0, z, -u])
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(at), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array((at.length / 3) * 2), 2))
  g.computeVertexNormals()
  return g
}
/** Moves every point of a shape, for folds, dents and bulges. */
function warp(g: BufferGeometry, f: (v: Vector3) => void): BufferGeometry {
  const p = g.getAttribute('position'), v = new Vector3()
  for (let i = 0; i < p.count; i++) { f(v.fromBufferAttribute(p, i)); p.setXYZ(i, v.x, v.y, v.z) }
  g.computeVertexNormals()
  return g
}
/** Thin cloth, hide or paper, with enough points to bend. */
const sheet = (x: number, y: number, z: number, bend: (v: Vector3) => void, nx = 8, nz = 5, ny = 1) => warp(new BoxGeometry(x, y, z, nx, ny, nz), bend)
/** Light and dark, or a colour of its own, for every point of a shape. */
function shaded(g: BufferGeometry, f: (x: number, y: number, z: number) => number | Color): BufferGeometry {
  const p = g.getAttribute('position'), c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i)); c.set(typeof k === 'number' ? [k, k, k] : [k.r, k.g, k.b], i * 3) }
  g.setAttribute('color', new BufferAttribute(c, 3))
  return g
}
const mix = (a: string, b: string, k: number) => new Color(a).lerp(new Color(b), max(0, min(1, k)))
/** Dirt gathers below, light falls above. */
const worn = (g: BufferGeometry, from: number, to: number, low = 0.6) => shaded(g, (_, y) => low + (1.08 - low) * max(0, min(1, (y - from) / (to - from))))
const many = (n: number, f: (i: number) => Part[] | Part): Part[] => Array.from({ length: n }, (_, i) => { const p = f(i); return (Array.isArray(p[0]) ? p : [p]) as Part[] }).flat()
const both = (f: (side: number) => Part[]): Part[] => [...f(-1), ...f(1)]
/** Turns and moves a finished group of pieces, small angles only about one axis at a time. */
const laid = (parts: Part[], at: P3, turn: P3 = [0, 0, 0]): Part[] => [[build(parts), '#ffffff', at, turn]]

// Weapons stand on their points or butts.
const grip = (y0: number, y1: number, r: number, colour: string, wrap: string): Part[] => [[tube(r, r * 0.92, y1 - y0, 8), colour, [0, (y0 + y1) / 2, 0]], ...many(4, i => [ring(r * 1.02, r * 0.2), wrap, [0, y0 + (y1 - y0) * (0.14 + i * 0.24), 0], [PI / 2 + 0.2, 0, 0]])]
interface Sword { long: number; wide: number; metal: string; guard: Part[]; pommel: Part; hilt?: [string, string]; groove?: string; glow?: number }
const sword = ({ long, wide, metal, guard, pommel, hilt = [LEATHER, DARK], groove, glow }: Sword): Part[] => [
  pommel, ...grip(0.022, 0.092, 0.011, ...hilt), ...guard,
  [edge([[wide, 0.1], [wide * 0.92, 0.1 + long * 0.45], [wide * 0.8, 0.1 + long * 0.86], [0, 0.1 + long]], 0.0065), metal, [0, 0, 0], undefined, glow, METAL],
  ...(groove ? [[box(wide * 0.42, long * 0.58, 0.0125), groove, [0, 0.11 + long * 0.29, 0], undefined, glow && glow * 3, METAL] as Part] : []),
]
const shaft = (h: number, colour = WOOD, r = 0.0105): Part[] => [[worn(tube(r * 0.9, r, h, 8), -h / 2, h / 2, 0.7), colour, [0, h / 2, 0]], [tube(r * 1.25, r * 1.1, 0.022, 8), IRON, [0, 0.011, 0], undefined, 0, METAL]]
const bow = (h: number, belly: number, colour: string, wrap: string, tip: string): Part[] => {
  const limb: P3[] = [[0.034, 0, 0], [0.012, h * 0.06, 0], [-belly * 0.7, h * 0.24, 0], [-belly, h * 0.42, 0], [-belly * 0.88, h * 0.5, 0], [-belly, h * 0.58, 0], [-belly * 0.7, h * 0.76, 0], [0.012, h * 0.94, 0], [0.034, h, 0]]
  return [[shaded(wire(limb, 0.0085, 30, 7), (_, y) => 0.75 + 0.45 * abs(y / h - 0.5) * 2), colour, [0, 0, 0]], [tube(0.0125, 0.0125, h * 0.13, 8), wrap, [-belly * 0.91, h * 0.5, 0]],
    ...both(i => [[ring(0.0125, 0.0025), tip, [-belly * 0.93, h * 0.5 + i * h * 0.066, 0], [PI / 2, 0, 0], 0, METAL], [ball(0.0105, 7), tip, [0.03, h * 0.5 + i * (h * 0.5 - 0.004), 0], undefined, 0, METAL]]), [tube(0.0018, 0.0018, h * 0.96, 4), '#efe6cc', [0.028, h / 2, 0]]]
}

// Torsos: a body, shoulders and what hangs from them.
const torso = (shape: P2[], colour: string, shine = 0, light = (y: number) => 0.7 + y * 2): Part => [shaded(turned(shape, 20, 0.62), (x, y) => light(y) * (1 - abs(x) * 1.2)), colour, [0, 0, 0], undefined, 0, shine]
const strap = (points: P3[], colour: string, r = 0.006): Part => [wire(points, r, 12, 5), colour, [0, 0, 0]]

/** A bar as it leaves the mould, wider below. */
const ingot = (colour: string, stamp: string, long = 0.17): Part[] => [
  [warp(box(0.068, 0.036, long), v => { if (v.y > 0) { v.x *= 0.74; v.z *= 0.9 } }), colour, [0, 0.018, 0], undefined, 0, METAL], [box(0.022, 0.0015, 0.044), stamp, [0, 0.0365, 0], undefined, 0, METAL],
]
const pile = (one: () => Part[], n = 3): Part[] => n === 3 ? [...laid(one(), [-0.039, 0, 0]), ...laid(one(), [0.039, 0, 0.004]), ...laid(one(), [0.002, 0.037, 0], [0, 0.12, 0])] : one()
const chunk = (r: number, seed: number, detail = 0): BufferGeometry => warp(new IcosahedronGeometry(r, detail), v => { const k = 0.82 + 0.3 * abs(sin(v.x * 91 + v.y * 57 + v.z * 73 + seed * 2.3)); v.multiplyScalar(k); v.y *= 0.85 })
/** A six-sided crystal with a cut point. */
const crystal = (r: number, h: number): BufferGeometry => turned([[0.001, 0], [r * 0.8, 0], [r, h * 0.35], [r * 0.86, h * 0.72], [0.001, h]], 6).toNonIndexed()
const flatly = (g: BufferGeometry): BufferGeometry => { g.computeVertexNormals(); return g }
const gem = (r: number, colour: string, at: P3, glow = 0.5): Part => [flatly(new IcosahedronGeometry(r, 0)), colour, at, [0.4, 0.3, 0], glow, WET]
/** Leans things back a little, as if propped up. */
const lean = (parts: Part[], tilt = -0.17): Part[] => laid(parts, [0, 0.004, 0], [tilt, 0, 0])
const heater = (w: number, h: number): P2[] => [[-w, h], [0, h * 1.06], [w, h], [w * 0.98, h * 0.62], [w * 0.72, h * 0.3], [0, 0], [-w * 0.72, h * 0.3], [-w * 0.98, h * 0.62]]

const MADE: Record<string, () => Part[]> = {
  dagger: () => [
    [ball(0.013, 9), IRON, [0, 0.013, 0], undefined, 0, METAL], ...grip(0.022, 0.082, 0.0105, DARK, TAN), [wire([[-0.036, 0.1, 0], [-0.02, 0.09, 0], [0, 0.088, 0], [0.02, 0.09, 0], [0.036, 0.1, 0]], 0.0062, 12), IRON, [0, 0, 0], undefined, 0, METAL],
    [edge([[0.017, 0.092], [0.0195, 0.13], [0.013, 0.2], [0, 0.262]], 0.007), STEEL, [0, 0, 0], undefined, 0, METAL],
  ],
  iron_sword: () => sword({ long: 0.29, wide: 0.02, metal: '#9aa4ab', groove: '#838c93', pommel: [tube(0.017, 0.017, 0.013, 12), IRON, [0, 0.014, 0], [PI / 2, 0, 0], 0, METAL], guard: [[box(0.104, 0.016, 0.02), IRON, [0, 0.097, 0], undefined, 0, METAL]] }),
  steel_sword: () => sword({ long: 0.325, wide: 0.0205, metal: BRIGHT, groove: '#9fb0ba', hilt: ['#5b2326', GOLD], pommel: [ball(0.0165, 10), GOLD, [0, 0.0155, 0], undefined, 0, METAL], guard: [[wire([[-0.062, 0.112, 0], [-0.045, 0.1, 0], [0, 0.095, 0], [0.045, 0.1, 0], [0.062, 0.112, 0]], 0.0075, 14), GOLD, [0, 0, 0], undefined, 0, METAL], ...both(i => [[ball(0.0105, 8), GOLD, [i * 0.063, 0.114, 0], undefined, 0, METAL]]), gem(0.009, '#b3283a', [0, 0.097, 0.009])] }),
  runeblade: () => [
    ...sword({ long: 0.35, wide: 0.0255, metal: '#4d6480', groove: undefined, hilt: ['#2c2147', '#8d7bc4'], glow: 0.05, pommel: gem(0.017, '#7fd0ff', [0, 0.017, 0], 0.9), guard: [...both(i => [[slab([[0, -0.009], [i * 0.05, 0.004], [i * 0.072, 0.036], [i * 0.04, 0.02], [0, 0.012]], 0.014), '#2f3850', [0, 0.095, 0], undefined, 0, METAL] as Part]), gem(0.0115, '#7fd0ff', [0, 0.098, 0.009], 0.9)] }),
    // Runes: a stem with a branch, each turned another way.
    ...many(5, i => { const y = 0.148 + i * 0.047; return [[box(0.0032, 0.028, 0.0155), '#9fe4ff', [0, y, 0], undefined, 1.5], [box(0.0032, 0.015, 0.0135), '#9fe4ff', [i % 2 ? 0.005 : -0.005, y + (i % 3 - 1) * 0.006, 0], [0, 0, i % 2 ? 0.9 : -0.9], 1.5]] as Part[] }),
  ],
  short_bow: () => bow(0.31, 0.066, WOOD, LEATHER, BRASS),
  longbow: () => [...bow(0.45, 0.078, '#5a3320', '#6e2a28', GOLD),
    // A quiver of its own, so it is not just a bigger bow.
    [turned([[0.001, 0], [0.018, 0], [0.024, 0.15], [0.02, 0.15], [0.001, 0.14]], 10), LEATHER, [0.072, 0, -0.01], [0, 0, -0.1]], [ring(0.024, 0.0035), GOLD, [0.0865, 0.146, -0.01], [PI / 2, 0.1, 0], 0, METAL],
    ...many(3, i => laid([[tube(0.002, 0.002, 0.2, 5), PALE, [0, 0.1, 0]], ...many(3, k => [box(0.0015, 0.03, 0.013), ['#c9443a', CREAM, '#c9443a'][i], [0, 0.183, 0], [0, k * 1.05, 0]] as Part)], [0.07 + i * 0.007, 0.03, -0.014 + (i % 2) * 0.012], [0, 0, -0.06 - i * 0.05]))],
  spear: () => [...shaft(0.38), [edge([[0.008, 0], [0.023, 0.03], [0.015, 0.075], [0, 0.112]], 0.0075), STEEL, [0, 0.392, 0], undefined, 0, METAL], [tube(0.0085, 0.0135, 0.034, 8), IRON, [0, 0.382, 0], undefined, 0, METAL], ...many(3, i => [ring(0.0125, 0.0028), '#9c3a2c', [0, 0.345 + i * 0.007, 0], [PI / 2, 0, 0]] as Part), ...many(4, i => [oval(0.004, 0.022, 0.003, 6), '#9c3a2c', [cos(i * 1.6) * 0.016, 0.325, sin(i * 1.6) * 0.016], [0, 0, cos(i * 1.6) * 0.35]] as Part)],
  halberd: () => [...shaft(0.4, '#5a3a22'), [edge([[0.011, 0], [0.013, 0.02], [0, 0.112]], 0.007), STEEL, [0, 0.398, 0], undefined, 0, METAL], [tube(0.014, 0.0155, 0.075, 8), IRON, [0, 0.36, 0], undefined, 0, METAL],
    [slab([[0.008, 0.012], [0.04, 0.026], [0.078, 0.05], [0.09, 0.012], [0.086, -0.026], [0.064, -0.058], [0.04, -0.022], [0.008, -0.014]], 0.012, 0.003), '#aab4bc', [0, 0.36, 0], undefined, 0, METAL], [slab([[0.078, 0.05], [0.0945, 0.012], [0.09, -0.028], [0.064, -0.058], [0.079, -0.024], [0.083, 0.012]], 0.0085, 0.002), BRIGHT, [0.0015, 0.36, 0], undefined, 0, METAL],
    [slab([[-0.008, 0.013], [-0.04, 0.008], [-0.066, -0.022], [-0.034, -0.01], [-0.008, -0.011]], 0.011, 0.003), '#aab4bc', [0, 0.364, 0], undefined, 0, METAL], ...both(i => [[box(0.005, 0.07, 0.004), IRON, [0, 0.285, i * 0.011], undefined, 0, METAL]])],
  war_axe: () => [...shaft(0.33, WOOD, 0.012), ...grip(0.05, 0.13, 0.0135, LEATHER, DARK), [box(0.036, 0.055, 0.03), IRON, [0, 0.285, 0], undefined, 0, METAL],
    ...both(i => [[slab([[i * 0.014, 0.018], [i * 0.05, 0.036], [i * 0.074, 0.062], [i * 0.088, 0], [i * 0.074, -0.062], [i * 0.05, -0.036], [i * 0.014, -0.018]], 0.014, 0.003, 8), '#8c969e', [0, 0.285, 0], undefined, 0, METAL], [slab([[i * 0.074, 0.062], [i * 0.093, 0.03], [i * 0.097, 0], [i * 0.093, -0.03], [i * 0.074, -0.062], [i * 0.084, 0]], 0.0085, 0.002), BRIGHT, [0, 0.285, 0], undefined, 0, METAL]]), [cone(0.0125, 0.045, 6), IRON, [0, 0.334, 0], undefined, 0, METAL]],
  mace: () => [...shaft(0.25, DARK, 0.012), ...grip(0.03, 0.1, 0.0135, '#5b2326', TAN), [tube(0.018, 0.014, 0.03, 10), IRON, [0, 0.235, 0], undefined, 0, METAL], [oval(0.026, 0.042, 0.026, 10), BLACK, [0, 0.29, 0], undefined, 0, METAL],
    ...many(7, i => [slab([[0.012, -0.036], [0.034, -0.026], [0.05, 0.002], [0.036, 0.024], [0.012, 0.036]], 0.008, 0.002), STEEL, [0, 0.29, 0], [0, (i * PI * 2) / 7, 0], 0, METAL] as Part), [cone(0.0125, 0.034, 8), STEEL, [0, 0.347, 0], undefined, 0, METAL]],

  cap: () => [
    [worn(warp(new SphereGeometry(0.076, 18, 8, 0, PI * 2, 0, PI / 2), v => { v.z *= 1.1; v.y *= 1.05 }), 0, 0.08, 0.65), LEATHER, [0, 0.022, 0]], [warp(tube(0.079, 0.081, 0.02, 20), v => { v.z *= 1.1 }), DARK, [0, 0.018, 0]],
    ...many(3, i => [warp(new TorusGeometry(0.0775, 0.0026, 5, 18, PI), v => { v.y *= 1.05 }), '#5e3b20', [0, 0.021, 0], [0, i * (PI / 3), 0]] as Part), [ball(0.01, 8), DARK, [0, 0.103, 0]], ...both(i => [[oval(0.006, 0.026, 0.02, 9), '#7a4d2a', [i * 0.078, 0.022, 0.008], [0, 0, i * 0.18]]]), ...many(6, i => [ball(0.0045, 6), BRASS, [sin((i - 2.5) * 0.42) * 0.081, 0.019, cos((i - 2.5) * 0.42) * 0.0885], undefined, 0, METAL] as Part),
  ],
  gloves: () => [...both(i => laid([
    [turned([[0.001, 0], [0.036, 0], [0.034, 0.012], [0.026, 0.045], [0.027, 0.052], [0.001, 0.055]], 14, 0.62), i < 0 ? '#8a5a34' : '#7f5230', [0, 0, 0]], [turned([[0.036, 0.002], [0.039, 0.004], [0.038, 0.014], [0.034, 0.015]], 14, 0.64), CREAM, [0, 0, 0]], [oval(0.03, 0.034, 0.014, 12), i < 0 ? TAN : '#9b6a3e', [0, 0.078, 0]],
    ...many(4, k => [oval(0.0078, 0.03, 0.0085, 8), i < 0 ? TAN : '#9b6a3e', [(k - 1.5) * 0.0145, [0.112, 0.121, 0.118, 0.106][i < 0 ? k : 3 - k], 0], [0, 0, (1.5 - k) * 0.07]] as Part), [oval(0.0085, 0.026, 0.009, 8), i < 0 ? TAN : '#9b6a3e', [-i * 0.034, 0.083, 0.003], [0, 0, i * 0.6]], [box(0.05, 0.006, 0.034), DARK, [0, 0.05, 0]], ...many(3, k => [box(0.0025, 0.022, 0.002), DARK, [(k - 1) * 0.012, 0.082, 0.0142]] as Part),
  ], [i * 0.042, 0.002, i * 0.008], [-0.12, -i * 0.25, -i * 0.1]))],
  buckler: () => lean([
    [tube(0.097, 0.097, 0.014, 24), WOOD, [0, 0.102, 0], [PI / 2, 0, 0]], ...many(5, i => { const x = (i - 2) * 0.036, h = Math.sqrt(0.094 ** 2 - (abs(x) + 0.0125) ** 2) * 2; return [box(0.0335, h, 0.009), ['#8b5d35', '#7a4f2c', '#946540', '#74492a', '#87592f'][i], [x, 0.102, 0.0085]] as Part }),
    [new TorusGeometry(0.098, 0.0085, 7, 26), IRON, [0, 0.102, 0.004], undefined, 0, METAL], [turned([[0.034, 0], [0.036, 0.004], [0.027, 0.018], [0.012, 0.03], [0.001, 0.032]], 16), STEEL, [0, 0.102, 0.012], [PI / 2, 0, 0], 0, METAL], [ring(0.035, 0.004), BLACK, [0, 0.102, 0.0135], undefined, 0, METAL], ...many(8, i => [ball(0.0055, 6), STEEL, [cos(i * PI / 4) * 0.097, 0.102 + sin(i * PI / 4) * 0.097, 0.0115], undefined, 0, METAL] as Part),
  ]),
  kite_shield: () => lean([
    [warp(slab(heater(0.086, 0.232), 0.014, 0.003), v => { v.z -= v.x * v.x * 1.4 }), IRON, [0, 0, 0], undefined, 0, METAL], [warp(slab(heater(0.077, 0.215), 0.01, 0.002), v => { v.z -= v.x * v.x * 1.4 }), '#8c2f2b', [0, 0.009, 0.0065]],
    [box(0.021, 0.196, 0.005), GOLD, [0, 0.12, 0.0125], undefined, 0, METAL], ...both(i => [[box(0.068, 0.021, 0.005), GOLD, [i * 0.039, 0.152, 0.0108], [0, i * 0.1, 0], 0, METAL]]), [turned([[0.024, 0], [0.021, 0.007], [0.001, 0.015]], 14), STEEL, [0, 0.152, 0.0145], [PI / 2, 0, 0], 0, METAL], ...both(i => [[ball(0.005, 6), STEEL, [i * 0.079, 0.222, 0.001], undefined, 0, METAL], [ball(0.005, 6), STEEL, [i * 0.082, 0.152, 0.001], undefined, 0, METAL]]),
  ]),
  leather_vest: () => [
    torso([[0.001, 0], [0.074, 0], [0.079, 0.008], [0.064, 0.06], [0.075, 0.135], [0.073, 0.165], [0.05, 0.19], [0.036, 0.198], [0.03, 0.19]], LEATHER), [turned([[0.066, 0.05], [0.0695, 0.052], [0.0685, 0.07], [0.065, 0.072]], 20, 0.66), DARK, [0, 0, 0]], [box(0.022, 0.024, 0.008), BRASS, [0, 0.061, 0.045], undefined, 0, METAL],
    [ring(0.037, 0.006), DARK, [0, 0.194, 0], [PI / 2, 0, 0]], ...both(i => [[oval(0.026, 0.017, 0.034, 10), TAN, [i * 0.068, 0.172, 0], [0, 0, -i * 0.55]], [oval(0.026, 0.013, 0.031, 10), DARK, [i * 0.08, 0.158, 0], [0, 0, -i * 0.75]]]),
    // Laced up the front.
    [box(0.004, 0.105, 0.004), INK, [0, 0.13, 0.0455]], ...many(5, i => [box(0.026, 0.0032, 0.0032), STRING, [0, 0.092 + i * 0.019, 0.048], [0, 0, i % 2 ? 0.45 : -0.45]] as Part), ...both(i => [[box(0.034, 0.03, 0.007), TAN, [i * 0.043, 0.027, 0.0405], [0.08, i * 0.4, 0]]]),
  ],
  chainmail: () => {
    // Rows of rings: the outline goes in and out, each row darker below.
    const rows: P2[] = [[0.001, 0]]
    for (let i = 0; i < 16; i++) { const y = i * 0.0122, r = y < 0.055 ? 0.081 - y * 0.24 : y < 0.14 ? 0.068 + (y - 0.055) * 0.11 : 0.077 - (y - 0.14) * 0.5; rows.push([r + 0.0025, y], [r - 0.0005, y + 0.0118]) }
    const mail = (x: number, y: number, z: number) => ((y / 0.0122) % 1 > 0.5 ? 0.5 : 1) * (0.72 + 0.42 * (floor((Math.atan2(z, x) / PI) * 13 + 40.5 + floor(y / 0.0122)) & 1))
    const sleeve: P2[] = [[0.001, 0]]
    for (let i = 0; i < 5; i++) sleeve.push([0.03 - i * 0.001, i * 0.0122], [0.027 - i * 0.001, i * 0.0122 + 0.0118])
    return [[shaded(turned(rows, 26, 0.62), mail), '#9aa4ab', [0, 0, 0], undefined, 0, METAL], ...both(i => [[shaded(turned(sleeve, 13), mail), '#9aa4ab', [i * 0.098, 0.112, 0], [0, 0, i * 0.5], 0, METAL], [ring(0.0285, 0.0035), BRASS, [i * 0.0975, 0.113, 0], [PI / 2, i * 0.5, 0], 0, METAL]]),
      [turned([[0.045, 0.185], [0.05, 0.187], [0.044, 0.203], [0.036, 0.203]], 18, 0.72), LEATHER, [0, 0, 0]], [turned([[0.07, 0.05], [0.0745, 0.052], [0.0735, 0.066], [0.069, 0.068]], 20, 0.64), LEATHER, [0, 0, 0]], [box(0.02, 0.022, 0.007), BRASS, [0, 0.059, 0.0475], undefined, 0, METAL]]
  },
  plate: () => [
    [turned([[0.06, 0.048], [0.066, 0.07], [0.078, 0.11], [0.08, 0.145], [0.068, 0.176], [0.04, 0.196], [0.001, 0.196]], 22, 0.68), STEEL, [0, 0, 0], undefined, 0, METAL], ...many(3, i => [turned([[0.064 + i * 0.007, 0.034 - i * 0.017], [0.068 + i * 0.007, 0.034 - i * 0.017], [0.062 + i * 0.007, 0.056 - i * 0.017], [0.055 + i * 0.006, 0.056 - i * 0.017]], 22, 0.68), i % 2 ? '#aab4bc' : STEEL, [0, 0, 0], undefined, 0, METAL] as Part),
    [turned([[0.066, 0.05], [0.0695, 0.052], [0.069, 0.06], [0.065, 0.062]], 22, 0.7), GOLD, [0, 0, 0], undefined, 0, METAL], [slab([[-0.005, 0], [-0.008, 0.07], [0, 0.112], [0.008, 0.07], [0.005, 0]], 0.012, 0.003), BRIGHT, [0, 0.066, 0.05], [0.05, 0, 0], 0, METAL], ...both(i => [strap([[i * 0.012, 0.165, 0.049], [i * 0.04, 0.15, 0.05], [i * 0.063, 0.118, 0.035]], GOLD, 0.0028)]).map((p): Part => [p[0], p[1], p[2], undefined, 0, METAL]),
    [turned([[0.045, 0.184], [0.051, 0.188], [0.044, 0.212], [0.037, 0.212]], 18, 0.74), GOLD, [0, 0, 0], undefined, 0, METAL],
    ...both(i => many(3, k => [warp(new SphereGeometry(0.041 - k * 0.005, 14, 6, 0, PI * 2, 0, PI / 2), v => { v.y *= 0.72 }), k === 1 ? '#aab4bc' : STEEL, [i * (0.076 + k * 0.012), 0.162 - k * 0.018, 0], [0, 0, -i * (0.35 + k * 0.22)], 0, METAL] as Part)), ...both(i => [[ball(0.006, 7), GOLD, [i * 0.082, 0.194, 0], undefined, 0, METAL]]),
  ],
  boots: () => both(i => laid([
    [slab([[-0.03, 0.012], [0.05, 0.012], [0.066, 0.02], [0.064, 0.036], [0.036, 0.05], [0.014, 0.064], [0.01, 0.135], [-0.032, 0.135], [-0.034, 0.06]], 0.046, 0.009), '#6b4326', [0, 0, 0], [0, -PI / 2, 0]], [slab([[-0.036, 0], [-0.012, 0], [-0.01, 0.005], [0.012, 0.005], [0.016, 0], [0.07, 0.002], [0.071, 0.013], [-0.037, 0.013]], 0.052, 0.002), INK, [0, 0, 0], [0, -PI / 2, 0]],
    [box(0.056, 0.024, 0.056), TAN, [0, 0.134, -0.011]], [box(0.053, 0.009, 0.055), DARK, [0, 0.088, -0.01]], [box(0.012, 0.014, 0.004), BRASS, [i * 0.012, 0.088, 0.019], undefined, 0, METAL], [box(0.05, 0.008, 0.03), DARK, [0, 0.05, 0.022], [0.55, 0, 0]], [box(0.043, 0.004, 0.04), '#2a1a10', [0, 0.1455, -0.011]],
  ], [i * 0.036, 0, i * 0.006], [0, i * 0.12, 0])),
  steel_helm: () => [
    [warp(new SphereGeometry(0.076, 20, 9, 0, PI * 2, 0, PI / 2), v => { v.y *= 1.12; v.z *= 1.12 }), STEEL, [0, 0.085, 0], undefined, 0, METAL], [warp(new TorusGeometry(0.0785, 0.0065, 6, 24), v => { v.y *= 1.12 }), GOLD, [0, 0.084, 0], [PI / 2, 0, 0], 0, METAL], [warp(new TorusGeometry(0.0785, 0.006, 6, 16, PI), v => { v.y *= 1.12; v.x *= 1.1 }), '#aab4bc', [0, 0.085, 0], [0, PI / 2, 0], 0, METAL],
    // Cheeks and neck, open at the face.
    [warp(new SphereGeometry(0.075, 18, 5, -PI / 2 + 0.95 + PI / 2 + PI / 2, PI * 2 - 1.9, PI / 2, 0.02), v => { v.z *= 1.1 }), IRON, [0, 0.085, 0], undefined, 0, METAL],
    ...both(i => [[warp(slab([[-0.03, 0.08], [0.03, 0.08], [0.036, 0.03], [0.016, 0], [-0.03, 0.012]], 0.006, 0.002), v => { v.z -= v.x * v.x * 5 }), '#aab4bc', [i * 0.073, 0.004, 0.018], [0, i * 1.28, 0], 0, METAL]]), [warp(slab([[-0.066, 0.075], [0.066, 0.075], [0.075, 0.018], [-0.075, 0.018]], 0.006, 0.002), v => { v.z -= v.x * v.x * 9 }), IRON, [0, 0.008, -0.08], [0, PI, 0], 0, METAL],
    [slab([[-0.0075, 0.062], [0.0075, 0.062], [0.0095, 0.006], [0, 0], [-0.0095, 0.006]], 0.007, 0.002), GOLD, [0, 0.03, 0.087], [0.06, 0, 0], 0, METAL], [oval(0.055, 0.05, 0.06, 12), INK, [0, 0.06, -0.004]],
  ],
  wardcloak: () => [
    [shaded(warp(turned([[0.001, 0.004], [0.095, 0], [0.09, 0.03], [0.073, 0.1], [0.06, 0.16], [0.058, 0.19], [0.04, 0.215], [0.001, 0.22]], 44, 0.7), v => { const a = Math.atan2(v.z, v.x), k = 1 + 0.1 * sin(a * 9) * max(0, 1 - v.y / 0.19); v.x *= k; v.z *= k }), (x, y, z) => mix('#1b2550', '#4059a8', 0.32 + 0.34 * sin(Math.atan2(z, x) * 9) + y * 1.4)), '#ffffff', [0, 0, 0]],
    [warp(turned([[0.034, 0.19], [0.062, 0.186], [0.066, 0.198], [0.046, 0.226], [0.032, 0.228]], 20, 0.78), v => { if (v.z < 0) v.y += 0.012 }), '#c9b98e', [0, 0, 0]], [warp(new SphereGeometry(0.047, 14, 8), v => { v.z = v.z * 0.8 - 0.018; v.y *= 0.8 }), '#2a3766', [0, 0.226, 0]],
    gem(0.0135, '#8fdcff', [0, 0.192, 0.053], 1), [ring(0.0155, 0.0032), GOLD, [0, 0.192, 0.049], undefined, 0, METAL],
    // Wards sewn along the hem.
    ...many(7, i => { const a = PI / 2 + (i - 3) * 0.36; return [[ring(0.0075, 0.0018), '#8fdcff', [cos(a) * 0.0985, 0.03, sin(a) * 0.0695], [-0.12, PI / 2 - a, 0], 0.9], [box(0.0022, 0.022, 0.0022), '#8fdcff', [cos(a) * 0.0985, 0.03, sin(a) * 0.0695], [-0.12, PI / 2 - a, 0], 0.9]] as Part[] }),
  ],

  twine: () => [
    [oval(0.05, 0.047, 0.05, 16), '#a88b56', [0, 0.047, 0]], ...many(9, i => [warp(new TorusGeometry(0.0495, 0.0036, 4, 15), v => { v.y *= 0.96 }), i % 2 ? '#dcc592' : '#c9ae78', [0, 0.047, 0], [0.5 + (i % 3) * 0.13, i * 0.35, (i % 2) * 0.3]] as Part), ...many(4, i => [new TorusGeometry(0.0505 - abs(i - 1.5) * 0.0015, 0.0034, 4, 16), '#e2cc9a', [0, 0.041 + i * 0.0068, 0], [PI / 2 + 0.22, 0, 0]] as Part), strap([[0.045, 0.02, 0.02], [0.07, 0.004, 0.035], [0.05, 0.004, 0.07], [0.015, 0.004, 0.06], [-0.02, 0.004, 0.08]], '#dcc592', 0.0032),
  ],
  oak: () => [...many(5, i => { const top = i > 2; return laid([[box(0.055, 0.021, 0.23), ['#a5743f', '#94683a', '#b07f49', '#9c6d3b', '#ab7a45'][i], [0, 0, 0]], ...both(k => [[box(0.049, 0.0165, 0.002), '#d6ab6c', [0, 0, k * 0.1152]], [ring(0.0062, 0.0011), '#8a5a2c', [((i * 5) % 3 - 1) * 0.011, 0, k * 0.1158]]]), ...many(2, k => [box(0.0016, 0.0215, 0.2), '#7a5029', [(k - 0.5) * 0.024, 0.0003, 0]] as Part)], [top ? (i - 3.5) * 0.061 : (i - 1) * 0.059, top ? 0.033 : 0.011, top ? 0.006 : 0], [0, ((i * 7) % 5 - 2) * 0.018, 0]) }), ...both(i => [strap([[-0.09, 0.001, i * 0.06], [-0.0905, 0.022, i * 0.06], [-0.064, 0.0455, i * 0.06], [0, 0.0465, i * 0.06], [0.066, 0.0455, i * 0.06], [0.0905, 0.022, i * 0.06], [0.09, 0.001, i * 0.06]], STRING, 0.0035)])],
  leather: () => [
    // Two folded hides under a rolled one.
    ...many(3, i => [sheet(0.155 - i * 0.006, 0.013, 0.125, v => { v.y += sin(v.x * 50 + i) * 0.0013 }), [DARK, TAN, LEATHER][i], [(i - 1) * 0.003, 0.0075 + i * 0.013, 0], [0, (i - 1) * 0.05, 0]] as Part), [shaded(tube(0.029, 0.029, 0.145, 18).toNonIndexed(), (x, _, z) => 0.8 + 0.2 * sin(Math.atan2(z, x) * 3)), TAN, [0, 0.07, 0], [0, 0, PI / 2]],
    ...both(i => many(3, k => [new TorusGeometry(0.025 - k * 0.0085, 0.0022, 4, 16), k % 2 ? LEATHER : '#d1a26c', [i * 0.0735, 0.07, 0], [0, PI / 2, 0]] as Part)), ...both(i => [[ring(0.0298, 0.0035), DARK, [i * 0.038, 0.07, 0], [0, PI / 2, 0]]]),
  ],
  iron: () => pile(() => ingot('#626b72', '#454c52')), steel: () => [...pile(() => ingot('#d3dde4', '#8fa3b2')), ...both(i => [[box(0.152, 0.003, 0.012), '#5b83a8', [0, 0.0015, i * 0.05]]])],
  coal: () => [
    [turned([[0.001, 0.004], [0.062, 0], [0.074, 0.012], [0.076, 0.04], [0.07, 0.044], [0.066, 0.03], [0.001, 0.028]], 18), '#77684c', [0, 0, 0]], ...many(9, i => { const a = i * 2.4, o = i ? 0.018 + (i % 4) * 0.011 : 0; return [flatly(chunk(0.026 - (i % 3) * 0.003, i)), i % 3 ? '#25262b' : '#34363d', [cos(a) * o, 0.047 + (i < 3 ? 0.03 : (i % 2) * 0.011), sin(a) * o], [i, i * 2, 0], 0, POLISH] as Part }), ...many(3, i => [ball(0.0055, 6), '#ff7a2a', [(i - 1) * 0.027, 0.056, 0.03 - i * 0.012], undefined, 1.1] as Part),
  ],
  silk: () => [
    ...[['#a34b83', -0.045, 0.031, 0], ['#3f6ea8', 0.045, 0.031, 0], ['#d9b25a', 0, 0.082, 0]].flatMap(([c, x, y]): Part[] => laid([[shaded(tube(0.03, 0.03, 0.15, 20).toNonIndexed(), (u, _, w) => 0.72 + 0.5 * max(0, sin(Math.atan2(w, u) * 2 + 1))), c as string, [0, 0, 0], [PI / 2, 0, 0], 0, -0.5], [tube(0.0085, 0.0085, 0.18, 9), PALE, [0, 0, 0], [PI / 2, 0, 0]], ...both(k => [[new TorusGeometry(0.02, 0.0016, 4, 16), '#ffffff', [0, 0, k * 0.0752]], [new TorusGeometry(0.013, 0.0014, 4, 14), '#ffffff', [0, 0, k * 0.0752]]])], [x as number, y as number, 0])),
    // The end of the top bolt hangs loose.
    [shaded(sheet(0.003, 0.09, 0.128, v => { v.x += sin(v.z * 60) * 0.0035 }, 1, 14, 2), (_, y, z) => 0.85 + 0.25 * sin(z * 60)), '#d9b25a', [0.031, 0.05, 0.004], undefined, 0, -0.5],
  ],
  moonstone: () => [
    [flatly(chunk(0.048, 4)), '#5f6673', [0, 0.02, 0], [0, 0.4, 0]], ...[[0, 0, 0.118, 0.021, 0, 0], [0.03, 0.006, 0.082, 0.016, 0, -0.5], [-0.029, 0.008, 0.088, 0.0165, 0.05, 0.42], [0.008, 0.028, 0.064, 0.0135, 0.55, -0.12], [-0.012, -0.026, 0.074, 0.0145, -0.5, 0.2]].map(([x, z, h, r, tx, tz]): Part => { const g = flatly(crystal(r, h)); return [shaded(g, (_, y) => mix('#4468c8', '#dbe8ff', (y / h) * 1.05)), '#ffffff', [x, 0.018, z], [tx, 0.3, tz], 0.2, WET] }),
  ],

  silver_ring: () => [
    // In its box, open.
    [box(0.1, 0.04, 0.085), '#5b1f2c', [0, 0.02, 0]], [box(0.088, 0.008, 0.073), '#e8dcc2', [0, 0.04, 0]], ...laid([[box(0.1, 0.024, 0.085), '#5b1f2c', [0, 0.0425, 0], [PI / 2, 0, 0]], [box(0.084, 0.07, 0.003), '#e8dcc2', [0, 0.0425, 0.012]]], [0, 0.04, -0.046], [-0.32, 0, 0]), [box(0.103, 0.005, 0.088), GOLD, [0, 0.036, 0], undefined, 0, METAL],
    [new TorusGeometry(0.0265, 0.0052, 9, 26), '#e6edf2', [0, 0.066, 0.004], [0, 0.25, 0], 0, METAL], [tube(0.0075, 0.0045, 0.009, 8), '#e6edf2', [0, 0.0965, 0.004], undefined, 0, METAL], [flatly(turned([[0.001, 0], [0.0135, 0.012], [0.009, 0.019], [0.001, 0.019]], 8).toNonIndexed()), '#6fc7ff', [0, 0.099, 0.004], undefined, 0.65, WET],
  ],
  jade_mask: () => lean([
    [shaded(warp(oval(0.068, 0.09, 0.04, 20), v => { if (v.y < 0) v.x *= 1 + v.y * 3.2; if (v.z < 0) v.z *= 0.25 }), (x, y, z) => mix('#2c7a58', '#7fd0a0', 0.3 + z * 9 + sin(x * 90 + y * 60) * 0.1)), '#ffffff', [0, 0.1, 0], undefined, 0.05, WET], [slab([[-0.0065, 0.034], [0.0065, 0.034], [0.0145, -0.004], [0, -0.01], [-0.0145, -0.004]], 0.02, 0.005), '#6cc493', [0, 0.094, 0.043], [-0.12, 0, 0], 0, WET],
    ...both(i => [[warp(oval(0.0195, 0.0105, 0.006, 12), v => { v.y += v.x * i * 0.25 }), INK, [i * 0.029, 0.118, 0.0345], [0, i * 0.35, 0]], [wire([[i * 0.008, 0.137, 0.042], [i * 0.028, 0.143, 0.037], [i * 0.052, 0.132, 0.022]], 0.0042, 10, 6), GOLD, [0, 0, 0], undefined, 0, METAL], [wire([[i * 0.02, 0.098, 0.041], [i * 0.036, 0.088, 0.034], [i * 0.033, 0.072, 0.031]], 0.0024, 9, 5), GOLD, [0, 0, 0], undefined, 0, METAL], [oval(0.0095, 0.021, 0.0095, 9), '#3f9670', [i * 0.066, 0.105, 0.002], undefined, 0, WET], [ring(0.0105, 0.0027), GOLD, [i * 0.069, 0.075, 0.004], undefined, 0, METAL]]),
    [oval(0.0205, 0.0068, 0.006, 11), INK, [0, 0.063, 0.0345]], [wire([[-0.022, 0.066, 0.034], [0, 0.071, 0.041], [0.022, 0.066, 0.034]], 0.0026, 9, 5), '#6cc493', [0, 0, 0], undefined, 0, WET], ...many(5, i => { const a = (i - 2) * 0.36; return [slab([[-0.0085, 0], [0.0085, 0], [0.0055, 0.026], [0, 0.034 - abs(i - 2) * 0.004], [-0.0055, 0.026]], 0.007, 0.002), i % 2 ? '#c43b4a' : GOLD, [sin(a) * 0.055, 0.103 + cos(a) * 0.073, 0.004], [0, 0, -a], 0, i % 2 ? POLISH : METAL] as Part }), gem(0.0085, '#ff6a5e', [0, 0.159, 0.036], 0.6),
  ]),
  crown_shard: () => [
    // Half a crown on a cushion, broken off at both ends.
    [sheet(0.17, 0.036, 0.13, v => { const k = 1 - (abs(v.x) / 0.085) ** 3 * 0.35 * (abs(v.z) / 0.065) ** 2; v.y *= k * 1.15 }, 8, 6, 2), '#5a2148', [0, 0.019, 0]], ...both(i => both(k => [[ball(0.0085, 8), GOLD, [i * 0.082, 0.016, k * 0.061], undefined, 0, METAL]])),
    ...laid([[new LatheGeometry([[0.062, 0], [0.066, 0.003], [0.066, 0.026], [0.062, 0.029], [0.059, 0.026], [0.059, 0.003], [0.062, 0]].map(p => new Vector2(...(p as P2))), 22, -1.9, 3.8), GOLD, [0, 0, 0], undefined, 0, METAL], ...[0.003, 0.026].map((y): Part => [new TorusGeometry(0.0655, 0.0032, 6, 24, 3.8), '#f2cf74', [0, y, 0], [PI / 2, 0, -PI / 2 + 1.9 - 3.8 + PI], 0, METAL]),
      ...many(5, i => { const a = (i - 2) * 0.78, tall = i === 2 ? 0.062 : i % 2 ? 0.034 : 0.048, x = sin(a) * 0.0625, z = cos(a) * 0.0625; return [[slab([[-0.0175, 0], [0.0175, 0], [0.006, tall * 0.55], [0, tall], [-0.006, tall * 0.55]], 0.006, 0.0015), GOLD, [x, 0.025, z], [0, a, 0], 0, METAL], [ball(i % 2 ? 0.0052 : 0.007, 8), i % 2 ? '#f4ead8' : '#f2cf74', [x, 0.027 + tall, z], undefined, 0, i % 2 ? WET : METAL], gem(i % 2 ? 0.0066 : 0.0095, ['#4f9dff', '#c43b4a', '#c43b4a', '#4f9dff', '#4fd07a'][i], [sin(a) * 0.068, 0.0145, cos(a) * 0.068], 0.55)] as Part[] })], [0, 0.036, -0.022], [0.1, 0, 0.07]),
  ],
}

const cache = new Map<string, BufferGeometry>()
const blocks = new Map<string, BufferGeometry>()
/** A plain block a little smaller than the item, to cast its shadow. Every lamp draws its shadows anew, and on a full shelf the real shapes would cost far more than they show. */
export function shadowOf(id: string): BufferGeometry {
  let b = blocks.get(id)
  if (!b) {
    const g = goods(id)
    g.computeBoundingBox()
    const { min: a, max: z } = g.boundingBox!
    b = new BoxGeometry((z.x - a.x) * 0.66, (z.y - a.y) * 0.88, (z.z - a.z) * 0.66).translate((a.x + z.x) / 2, (a.y + z.y) * 0.46, (a.z + z.z) / 2).toNonIndexed()
    for (const name of ['uv', 'normal']) b.deleteAttribute(name)
    blocks.set(id, b)
  }
  return b
}
export const ITEM_IDS = [...Object.keys(MADE), ...Object.keys(WARES)]
let plain = false
/** Low graphics put rougher models on shelves, stalls and in crates. Returns whether that changed, so what stands there can be built again. */
export function rougher(on: boolean): boolean { const changed = plain !== on; plain = on; return changed }
export function goods(id: string, rough = plain): BufferGeometry {
  const key = rough ? `${id} rough` : id
  let g = cache.get(key)
  if (!g) {
    detail.rough = rough
    try { cache.set(key, (g = id in WARES ? WARES[id]() : build(MADE[id]()))) } finally { detail.rough = false }
  }
  return g
}
