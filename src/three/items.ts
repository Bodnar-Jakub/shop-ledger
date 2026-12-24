import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, ExtrudeGeometry, IcosahedronGeometry, LatheGeometry as Lathe, Shape, SphereGeometry as Sphere, TorusGeometry as Torus, TubeGeometry, Vector2, Vector3 } from 'three'
import { ball, box, build, cone, detail, oval, type Part, ring, sides, tube, turned } from './models'

// The same shapes as three.js has, with fewer sides while rough models are built.
class LatheGeometry extends Lathe { constructor(points: Vector2[], n: number, from?: number, round?: number) { super(points, sides(n, 5), from, round) } }
class SphereGeometry extends Sphere { constructor(r: number, w: number, h: number, ...cut: number[]) { super(r, sides(w, 5), sides(h, 3), ...cut) } }
class TorusGeometry extends Torus { constructor(r: number, t: number, n: number, m: number, arc?: number) { super(r, t, sides(n, 3), sides(m), arc) } }

/** Everything the shop sells, about as large as a hand to a forearm. Each stands on y = 0 and faces +z. The pictures in the ledger are taken of these. */
type P2 = [number, number]
type P3 = [number, number, number]
const { cos, sin, PI, abs, max, min, floor, hypot } = Math
const WOOD = '#7a4f2c', DARK = '#4a3020', PALE = '#b78a55', STEEL = '#c3ccd4', BRIGHT = '#e6eef2', IRON = '#828b92', BLACK = '#3d4046', GOLD = '#d9a441', BRASS = '#b98836', LEATHER = '#8a5a34', TAN = '#a8764a', INK = '#17110d', CORK = '#a87c4e', PAPER = '#dcc898', CREAM = '#efe2c0', STRING = '#d6c08e', GLASS = '#c4dcd8'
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

// Bottles: what is inside ends at a level, with clear glass above it.
interface Flask { shape: P2[]; full: number; liquid: string; top?: string; sides?: number; glow?: number; flat?: number }
const flask = ({ shape, full, liquid, top, sides = 18, glow = 0.3, flat = 1 }: Flask): Part[] => {
  const points: P2[] = []
  shape.forEach((p, i) => { const q = shape[i - 1]; if (q && q[1] < full && p[1] > full) { const k = (full - q[1]) / (p[1] - q[1]), r = q[0] + (p[0] - q[0]) * k; points.push([r, full - 0.0004], [r, full + 0.0004]) } points.push(p) })
  const deep = new Color(liquid), light = mix(liquid, top ?? '#ffffff', top ? 0.85 : 0.35), glass = new Color(GLASS).multiplyScalar(0.8)
  return [[shaded(new LatheGeometry(points.map(p => new Vector2(...p)), sides).scale(1, 1, flat), (_, y) => (y > full ? glass : deep.clone().lerp(light, (y / full) ** 2 * 0.8))), '#ffffff', [0, 0, 0], undefined, glow, WET]]
}
const glint = (x: number, y: number, z: number, h: number): Part => [oval(0.0035, h, 0.002, 7), '#f4fffb', [x, y, z], [0, -0.5, 0.12], 0.5, WET]
const cork = (y: number, r: number, h = 0.024): Part => [tube(r * 1.12, r * 0.9, h, 9), CORK, [0, y + h / 2 - 0.004, 0]]
const lip = (y: number, r: number, colour = GLASS): Part => [ring(r, r * 0.22), colour, [0, y, 0], [PI / 2, 0, 0], 0.05, WET]

const loaf = (long: number, r: number): Part[] => [
  [shaded(oval(long, r, r * 0.82, 16), (x, y) => mix('#e0a458', '#8f5420', (y / r) * 0.75 + abs(x / long) * 0.35)), '#ffffff', [0, r * 0.86, 0]],
  // Slashes across the crust, following its curve.
  ...many(4, i => { const at = (k: number): P3 => { const x = (i - 1.5) * long * 0.4 + k * long * 0.12, z = k * r * 0.52; return [x, r * 0.86 + r * Math.sqrt(max(0, 1 - (x / long) ** 2 - (z / (r * 0.82)) ** 2)) - 0.001, z] }; return [wire([at(-1), at(-0.5), at(0), at(0.5), at(1)], r * 0.085, 8, 5), '#f6e0b0', [0, 0, 0]] as Part }),
]
const apple = (red: string, side: string, r = 0.042): Part[] => [
  [shaded(turned([[0.001, 0.12], [0.45, 0.02], [0.86, 0.3], [1, 0.85], [0.92, 1.35], [0.55, 1.68], [0.2, 1.62], [0.001, 1.45]].map(([x, y]): P2 => [x * r, y * r]), 14), (x, y, z) => mix(side, red, 0.55 + sin(Math.atan2(z, x) * 2) * 0.35 + y * 5)), '#ffffff', [0, 0, 0], undefined, 0, POLISH],
  [tube(0.0018, 0.0025, 0.022, 5), DARK, [0, r * 1.72, 0], [0.2, 0, 0.25]], [oval(0.013, 0.002, 0.006, 7), '#6d9a3e', [0.012, r * 1.86, 0], [0, 0.4, 0.45]],
]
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

  salve: () => [[worn(turned([[0.001, 0], [0.043, 0], [0.054, 0.014], [0.055, 0.04], [0.046, 0.056], [0.001, 0.056]], 18), 0, 0.05, 0.7), '#4f7f92', [0, 0, 0], undefined, 0, POLISH], [slab([[0, 0.014], [0.009, 0.004], [0, -0.012], [-0.009, 0.004]], 0.004, 0), '#d8f0c0', [0, 0.028, 0.0555]], [shaded(turned([[0.001, 0.08], [0.02, 0.077], [0.045, 0.068], [0.049, 0.058], [0.058, 0.047], [0.054, 0.05], [0.045, 0.056]].reverse() as P2[], 18), (x, _, z) => 0.82 + 0.22 * sin(Math.atan2(z, x) * 10)), '#c9d8a8', [0, 0, 0]], [ring(0.0475, 0.0035), STRING, [0, 0.0585, 0], [PI / 2, 0, 0]],
    ...both(i => [[oval(0.011, 0.0055, 0.002, 7), '#7fb069', [i * 0.0085, 0.083, 0.002], [PI / 2 - 0.2, 0, i * 0.6]]]), [oval(0.0115, 0.0055, 0.002, 7), '#8fc277', [0, 0.083, -0.009], [PI / 2, 0, PI / 2]]],
  antidote: () => [...flask({ shape: [[0.001, 0], [0.04, 0], [0.045, 0.006], [0.045, 0.075], [0.036, 0.09], [0.016, 0.098], [0.016, 0.115], [0.001, 0.115]], full: 0.072, liquid: '#2f9b86', sides: 4 }).map(([g, c, at, , ...rest]): Part => [flatly(g.toNonIndexed()), c, at, [0, PI / 4, 0], ...rest]), lip(0.114, 0.017), cork(0.115, 0.0155), [box(0.04, 0.034, 0.003), PAPER, [0, 0.038, 0.0325]], [slab([[0, 0.013], [0.007, 0.004], [0, -0.011], [-0.007, 0.004]], 0.002, 0), '#2f7a4c', [0, 0.038, 0.0345]], [box(0.0015, 0.024, 0.0015), '#1f5a38', [0, 0.037, 0.0355]]],
  tonic: () => [...flask({ shape: [[0.001, 0], [0.026, 0], [0.031, 0.006], [0.026, 0.016], [0.031, 0.026], [0.026, 0.036], [0.031, 0.046], [0.026, 0.056], [0.031, 0.066], [0.026, 0.076], [0.03, 0.086], [0.026, 0.1], [0.0125, 0.12], [0.0125, 0.146], [0.001, 0.146]], full: 0.092, liquid: '#d9901f', top: '#ffd76a' }), lip(0.145, 0.0135), cork(0.146, 0.0122), [box(0.0025, 0.03, 0.0025), STRING, [0.014, 0.112, 0.012], [0.2, 0, 0.3]], [box(0.018, 0.024, 0.002), PAPER, [0.022, 0.09, 0.024], [-0.1, 0.5, 0.2]], glint(-0.014, 0.05, 0.027, 0.03)],
  healing: () => [...flask({ shape: [[0.001, 0], [0.03, 0], [0.049, 0.018], [0.057, 0.046], [0.05, 0.074], [0.03, 0.094], [0.0155, 0.104], [0.015, 0.136], [0.001, 0.136]], full: 0.072, liquid: '#b3202c', top: '#ff6a5e', sides: 22 }), lip(0.135, 0.0165), cork(0.136, 0.0148), [ring(0.0165, 0.003), GOLD, [0, 0.107, 0], [PI / 2, 0, 0], 0, METAL], [box(0.0085, 0.03, 0.004), '#fbeee0', [0, 0.046, 0.0565], undefined, 0.15], [box(0.03, 0.0085, 0.004), '#fbeee0', [0, 0.046, 0.0565], undefined, 0.15], glint(-0.031, 0.062, 0.043, 0.013)],
  night_eye: () => [...flask({ shape: [[0.001, 0], [0.034, 0], [0.038, 0.006], [0.038, 0.05], [0.028, 0.062], [0.014, 0.066], [0.014, 0.078], [0.001, 0.078]], full: 0.056, liquid: '#3b2470', top: '#8a63d8', glow: 0.35 }), [tube(0.0165, 0.0165, 0.016, 12), '#22262e', [0, 0.085, 0], undefined, 0, POLISH], [oval(0.0125, 0.021, 0.0125, 10), '#6e2a28', [0, 0.11, 0], undefined, 0, POLISH],
    [oval(0.022, 0.0125, 0.004, 12), '#f3ecd2', [0, 0.031, 0.0365], undefined, 0.1], [oval(0.0095, 0.0105, 0.004, 10), '#8fe04a', [0, 0.031, 0.0385], undefined, 0.8], [oval(0.0024, 0.0095, 0.004, 7), INK, [0, 0.031, 0.0405]]],
  fire_oil: () => [...flask({ shape: [[0.001, 0], [0.052, 0], [0.056, 0.007], [0.046, 0.035], [0.028, 0.075], [0.0155, 0.1], [0.0155, 0.12], [0.001, 0.12]], full: 0.062, liquid: '#d1480f', top: '#ffb02e', glow: 0.75 }), lip(0.119, 0.0165), [warp(tube(0.014, 0.0125, 0.03, 9), v => { v.x += v.y * 0.25 }), '#d8cdb0', [0, 0.133, 0]], [oval(0.011, 0.015, 0.01, 8), '#8d8168', [0.006, 0.152, 0], [0, 0, -0.4]], [ring(0.0165, 0.0024), DARK, [0, 0.109, 0], [PI / 2, 0, 0]],
    [slab([[0, 0.019], [0.006, 0.007], [0.0095, -0.004], [0.004, -0.013], [-0.004, -0.013], [-0.0095, -0.002], [-0.003, 0.003]], 0.003, 0.0005), '#ffe07a', [0, 0.03, 0.0485], [-0.35, 0, 0], 1.2]],
  swiftness: () => [...flask({ shape: [[0.001, 0], [0.024, 0], [0.027, 0.005], [0.02, 0.022], [0.031, 0.055], [0.033, 0.085], [0.024, 0.118], [0.011, 0.14], [0.011, 0.165], [0.001, 0.165]], full: 0.1, liquid: '#1c86c4', top: '#8be8ff', glow: 0.45 }), lip(0.164, 0.012), [cone(0.013, 0.03, 9), GOLD, [0, 0.18, 0], undefined, 0, METAL],
    ...both(i => many(3, k => [slab([[0, 0], [i * 0.03, 0.02], [i * 0.036, 0.03], [i * 0.012, 0.019], [0, 0.011]], 0.004, 0.001), GOLD, [i * 0.028, 0.092 - k * 0.013, 0], [0, 0, -i * k * 0.28], 0, METAL] as Part)), [wire([[0.02, 0.022, 0.012], [-0.004, 0.036, 0.029], [-0.029, 0.052, 0.012], [0.004, 0.072, 0.034], [0.03, 0.09, 0.013]], 0.0022, 16, 5), '#d8f8ff', [0, 0, 0], undefined, 0.7]],
  iron_skin: () => [...flask({ shape: [[0.001, 0], [0.046, 0], [0.05, 0.006], [0.05, 0.076], [0.04, 0.09], [0.019, 0.096], [0.019, 0.11], [0.001, 0.11]], full: 0.08, liquid: '#33475a', top: '#7f9db3', sides: 6, glow: 0.1 }).map(([g, ...rest]): Part => [flatly(g.toNonIndexed()), ...rest]), ...[0.016, 0.066].map((y): Part => [tube(0.0525, 0.0525, 0.01, 6), IRON, [0, y, 0], undefined, 0, METAL]), ...many(6, i => [box(0.008, 0.055, 0.006), BLACK, [cos(i * PI / 3) * 0.0505, 0.041, sin(i * PI / 3) * 0.0505], [0, -i * PI / 3 + PI / 2, 0], 0, METAL] as Part), [tube(0.022, 0.022, 0.016, 6), IRON, [0, 0.117, 0], undefined, 0, METAL], [ring(0.011, 0.003), IRON, [0, 0.134, 0], undefined, 0, METAL], [slab([[-0.012, 0.014], [0.012, 0.014], [0.011, -0.002], [0, -0.014], [-0.011, -0.002]], 0.005, 0.001), STEEL, [0, 0.041, 0.045], undefined, 0, METAL]],
  elixir: () => [[turned([[0.001, 0], [0.04, 0], [0.042, 0.005], [0.016, 0.014], [0.012, 0.024], [0.03, 0.036], [0.026, 0.038]], 16), GOLD, [0, 0, 0], undefined, 0, METAL], ...flask({ shape: [[0.001, 0], [0.028, 0.004], [0.048, 0.026], [0.05, 0.05], [0.036, 0.076], [0.016, 0.092], [0.0135, 0.118], [0.001, 0.118]], full: 0.058, liquid: '#8e1f86', top: '#ff8bf0', sides: 20, glow: 0.55 }).map(([g, ...r]): Part => [g.translate(0, 0.03, 0), ...r]),
    ...many(3, i => { const a = i * 2.094 + PI / 2; return [wire([[cos(a) * 0.03, 0.036, sin(a) * 0.03], [cos(a) * 0.053, 0.07, sin(a) * 0.053], [cos(a) * 0.043, 0.1, sin(a) * 0.043]], 0.003, 10, 5), GOLD, [0, 0, 0], undefined, 0, METAL] as Part }), [ring(0.0155, 0.0035), GOLD, [0, 0.146, 0], [PI / 2, 0, 0], 0, METAL], [flatly(crystal(0.014, 0.038)), '#ffd9fb', [0, 0.148, 0], undefined, 0.5, WET], ...many(4, i => [ball(0.0032, 6), '#ffe9fd', [(i - 1.5) * 0.013, 0.058 + (i % 2) * 0.013, 0.048 - abs(i - 1.5) * 0.006], undefined, 1.1] as Part)],
  phoenix: () => [[turned([[0.001, 0], [0.034, 0], [0.036, 0.006], [0.014, 0.016], [0.001, 0.016]], 14), GOLD, [0, 0, 0], undefined, 0, METAL], ...flask({ shape: [[0.001, 0.01], [0.022, 0.014], [0.044, 0.04], [0.044, 0.062], [0.026, 0.1], [0.0125, 0.126], [0.001, 0.13]], full: 0.095, liquid: '#e0560c', top: '#ffc23a', sides: 20, glow: 0.55 }),
    ...both(i => many(3, k => [slab([[0, 0], [i * 0.022, 0.012], [i * 0.036, 0.048 - k * 0.008], [i * 0.014, 0.032], [0, 0.017]], 0.004, 0.001), k === 1 ? '#f0c65a' : GOLD, [i * 0.034, 0.028 + k * 0.012, 0.004 - k * 0.004], [0, i * 0.3, -i * k * 0.32], 0, METAL] as Part)), [ring(0.014, 0.0035), GOLD, [0, 0.128, 0], [PI / 2, 0, 0], 0, METAL],
    ...many(3, i => [slab([[0, 0], [0.013, 0.014], [0.009, 0.034], [0.002, 0.056], [-0.004, 0.034], [-0.012, 0.018]], 0.005, 0.0015), i ? '#ff8a2a' : '#ffd05a', [0, 0.13, 0], [0, i * 1.05, 0], 1] as Part)],

  bread: () => loaf(0.096, 0.045),
  apples: () => [...laid(apple('#a8231f', '#d9a03a'), [-0.043, 0, 0.012], [0, 0.4, 0]), ...laid(apple('#bb2f26', '#e0b04a'), [0.044, 0, 0.018], [0, 2, 0]), ...laid(apple('#7f9a34', '#b9b94a', 0.04), [0.002, 0, -0.05], [0, 1, 0]), ...laid(apple('#b3271f', '#dba23a', 0.041), [0.002, 0.058, -0.004], [0.15, 3, 0.1])],
  cheese: () => [
    // A wheel with a slice taken out, and the slice beside it.
    [warp(turned([[0.001, 0], [0.086, 0], [0.092, 0.012], [0.092, 0.046], [0.086, 0.058], [0.001, 0.058]], 24), () => {}).toNonIndexed(), '#d9932f', [0, 0, -0.008]], [slab([[0, 0], [0.058, 0.0735], [0.072, 0.052], [0.084, 0.03]], 0.0605, 0.0005), '#f6dc86', [0, 0.029, -0.008], [PI / 2, 0, 0]],
    ...[[0.03, 0.0594, 0.03], [-0.03, 0.058, 0.02], [-0.045, 0.058, -0.03], [0.02, 0.058, -0.045]].map(([x, y, z], i): Part => [oval(0.009 - (i % 2) * 0.003, 0.0016, 0.007, 8), i ? '#b97a22' : '#d9b04e', [x, y, z]]), ...laid([[slab([[0, 0], [0.074, 0.02], [0.074, -0.02]], 0.05, 0.002), '#f3d272', [0, 0, 0], [PI / 2, 0, 0]], [box(0.005, 0.05, 0.042), '#d9932f', [0.076, 0, 0]], ...many(4, i => [ball(0.0055, 7), '#c9993a', [0.022 + i * 0.014, (i % 2 ? 0.01 : -0.01), 0.0095 + i * 0.0032]] as Part)], [-0.02, 0.026, 0.078], [0, 0.15, 0]),
  ],
  smoked_fish: () => laid([[box(0.13, 0.01, 0.225), PALE, [0, 0.005, 0]], ...both(i => laid([
    [shaded(warp(oval(0.021, 0.026, 0.078, 14), v => { if (v.z < 0) { const k = 1 + v.z * 6; v.x *= k; v.y *= k } }), (_, y, z) => mix('#e0b064', '#7b4a20', y * 26 + 0.45 + sin(z * 170) * 0.13)), '#ffffff', [0, 0, 0], undefined, 0, POLISH], [slab([[0, 0], [0.026, 0.03], [0.012, 0.024], [0, 0.016], [-0.012, 0.024], [-0.026, 0.03]], 0.004, 0.001), '#6d411d', [0, 0, -0.066], [-PI / 2, PI / 2, 0]], [slab([[-0.026, 0], [0.018, 0], [0.004, 0.017], [-0.016, 0.014]], 0.003, 0.0005), '#6d411d', [0, 0.021, 0], [0, PI / 2, 0]],
    ...both(k => [[ball(0.0048, 7), '#f2e2b0', [k * 0.0135, 0.007, 0.056]], [ball(0.003, 6), INK, [k * 0.0165, 0.0075, 0.058]]]), [new TorusGeometry(0.019, 0.0016, 5, 12, PI), '#5c3514', [0, 0, 0.041]],
  ], [i * 0.031, 0.032, i * 0.012], [0, i * 0.1, 0])), ...both(i => [strap([[i * 0.05, 0.012, -0.03], [i * 0.031, 0.06, -0.03], [0, 0.036, -0.03]], STRING, 0.002)])], [0, 0, 0], [0, PI / 2 + 0.3, 0]),
  salted_beef: () => laid([
    [shaded(warp(oval(0.09, 0.052, 0.05, 18), v => { if (v.x > 0) { const k = 1 - v.x * 5.5; v.y *= k; v.z *= k } }), (x, y) => mix('#a5442f', '#5d1f18', 0.35 + x * 3 + sin(y * 120 + x * 40) * 0.18)), '#ffffff', [0, 0, 0], undefined, 0, POLISH], [turned([[0.001, 0], [0.046, 0.001], [0.043, 0.009], [0.001, 0.012]], 16, 0.95), '#e9cfae', [-0.066, 0, 0], [0, 0, PI / 2]], [turned([[0.001, 0], [0.036, 0.001], [0.034, 0.006], [0.001, 0.008]], 16, 0.95), '#b8433a', [-0.074, 0, 0], [0, 0, PI / 2]], [ring(0.009, 0.0045), '#f3ead2', [-0.083, 0.004, 0], [0, PI / 2, 0]],
    [tube(0.0085, 0.01, 0.055, 9), '#f0e6cd', [0.108, 0, 0], [0, 0, PI / 2]], ...both(i => [[ball(0.0115, 9), '#f0e6cd', [0.137, i * 0.007, 0]]]), ...many(3, i => [warp(new TorusGeometry([0.052, 0.046, 0.033][i], 0.0024, 5, 18), v => { v.x *= 0.97 }), STRING, [-0.03 + i * 0.035, 0, 0], [0, PI / 2, 0]] as Part),
  ], [-0.015, 0.05, 0], [0, 0.12, -0.13]),
  honey: () => [
    [shaded(turned([[0.001, 0], [0.04, 0], [0.054, 0.018], [0.057, 0.045], [0.048, 0.075], [0.04, 0.084], [0.044, 0.092], [0.036, 0.094], [0.034, 0.086], [0.001, 0.086]], 20), (_, y) => (y > 0.0855 ? mix('#d98a1e', '#ffc04a', 0.4) : mix('#a86a34', '#d59a55', y * 11 + 0.15 * sin(y * 500)))), '#ffffff', [0, 0, 0], undefined, 0.06, POLISH],
    // Running over the rim.
    ...[[0.4, 0.034], [1.25, 0.052], [2.1, 0.026], [2.7, 0.04]].map(([a, long]): Part => [oval(0.0085, long * 0.6, 0.005, 9), '#f0a322', [cos(a) * 0.047, 0.088 - long * 0.5, sin(a) * 0.05], undefined, 0.35, WET]), [ring(0.041, 0.0055), '#f0a322', [0, 0.092, 0], [PI / 2, 0, 0], 0.35, WET],
    ...laid([[tube(0.0035, 0.0035, 0.1, 7), PALE, [0, 0.03, 0]], ...many(4, i => [oval(0.0135 - abs(i - 1.5) * 0.002, 0.0035, 0.0135 - abs(i - 1.5) * 0.002, 9), PALE, [0, 0.088 + i * 0.0085, 0]] as Part)], [0.004, 0.06, -0.006], [0.2, 0, -0.42]),
    [box(0.034, 0.026, 0.003), PAPER, [0, 0.036, 0.0555]], [slab([[-0.008, 0.0045], [0, 0.009], [0.008, 0.0045], [0.008, -0.0045], [0, -0.009], [-0.008, -0.0045]], 0.002, 0), '#d98a1e', [0, 0.036, 0.058]],
  ],
  ale: () => [
    [shaded(turned([[0.001, 0.006], [0.054, 0.006], [0.056, 0], [0.06, 0], [0.072, 0.045], [0.0755, 0.08], [0.072, 0.115], [0.06, 0.16], [0.056, 0.16], [0.054, 0.153], [0.001, 0.153]], 24), (x, y, z) => (hypot(x, z) < 0.053 && y > 0.1 ? 0.8 : 0.85) * (0.78 + 0.34 * ((floor((Math.atan2(z, x) + PI) * 2.55) * 7) % 4) / 3)), '#9a6231', [0, 0, 0]], ...[[0.014, 0.0645], [0.05, 0.0742], [0.11, 0.0742], [0.146, 0.0645]].map(([y, r]): Part => [tube(r, r, 0.0095, 24), BLACK, [0, y, 0], undefined, 0, METAL]),
    [tube(0.0065, 0.0075, 0.034, 8), PALE, [0, 0.032, 0.083], [PI / 2, 0, 0]], [tube(0.0042, 0.0042, 0.026, 7), WOOD, [0, 0.044, 0.093]], [box(0.022, 0.006, 0.007), WOOD, [0, 0.058, 0.093]], [box(0.026, 0.026, 0.004), PAPER, [0, 0.082, 0.0755]], [box(0.012, 0.014, 0.002), GOLD, [-0.001, 0.08, 0.0782]], [box(0.013, 0.005, 0.0022), '#fff8e4', [-0.001, 0.0885, 0.0784]],
  ],
  trail_rations: () => [
    // A waxed cloth, open enough to show what is in it.
    [shaded(warp(box(0.15, 0.05, 0.1), v => { v.x *= 1 - max(0, v.y) * 2; v.z *= 1 - max(0, v.y) * 2 }), (_, y) => 0.8 + y * 5), '#9b8a58', [0, 0.025, 0]], ...both(i => [[slab([[-0.05, 0], [0.05, 0], [0.032, 0.034], [-0.032, 0.034]], 0.004, 0.001), '#ad9b66', [i * 0.071, 0.045, 0], [0, i * PI / 2, 0]]]).map(([g, c, at, turn]): Part => [g, c, at, turn]),
    ...many(3, i => [tube(0.029, 0.029, 0.011, 14), i % 2 ? '#d3a45e' : '#c29048', [-0.034 + i * 0.013, 0.071, -0.002], [0, 0, PI / 2 - 0.25]] as Part), ...many(3, i => [warp(box(0.013, 0.062, 0.007), v => { v.x += sin(v.y * 60) * 0.003 }), ['#6b2a1c', '#7d3624', '#5c2216'][i], [0.024 + i * 0.013, 0.07, 0.012 - i * 0.012], [0.1, 0.3, -0.2 - i * 0.1]] as Part), [ball(0.013, 9), '#8a2f3f', [0.03, 0.058, 0.032]], [ball(0.012, 9), '#6e3b6a', [0.012, 0.057, 0.034]],
    [box(0.154, 0.006, 0.106), DARK, [0, 0.018, 0]], [box(0.012, 0.03, 0.004), DARK, [0, 0.014, 0.0525]], [box(0.018, 0.016, 0.006), BRASS, [0, 0.019, 0.055], undefined, 0, METAL],
  ],
  spiced_wine: () => [
    [turned([[0.001, 0], [0.036, 0], [0.039, 0.006], [0.039, 0.088], [0.032, 0.112], [0.0145, 0.132], [0.0135, 0.182], [0.001, 0.182]], 20), '#3c1220', [0, 0, 0], undefined, 0.12, WET], [turned([[0.0165, 0.166], [0.0175, 0.17], [0.0165, 0.192], [0.001, 0.194]], 14), '#9c2233', [0, 0, 0], undefined, 0, POLISH], ...[-0.6, 0.5, 2.1].map((a, i): Part => [oval(0.0042, 0.012, 0.0038, 7), '#9c2233', [cos(a + PI / 2) * 0.0155, 0.162 - i * 0.004, sin(a + PI / 2) * 0.0155], undefined, 0, POLISH]),
    [turned([[0.0405, 0.036], [0.041, 0.037], [0.041, 0.08], [0.0405, 0.081]], 20), PAPER, [0, 0, 0]], [box(0.026, 0.0025, 0.002), '#8c2f2b', [0, 0.071, 0.0412]], ...many(5, i => [slab([[0, 0.011], [0.0032, 0.0032], [0, 0], [-0.0032, 0.0032]], 0.002, 0), '#b8762c', [0, 0.054, 0.0418], [0, 0, i * 1.257]] as Part), glint(-0.016, 0.1, 0.031, 0.009),
    ...both(i => [[tube(0.0052, 0.0052, 0.052, 8), i < 0 ? '#8a4a22' : '#9c5a2c', [0.052 + i * 0.006, 0.0055, 0.028], [PI / 2, 0, 0.18 * i]]]), [ring(0.0125, 0.0022), STRING, [0.052, 0.008, 0.028]],
  ],
  feast_basket: () => [
    ...many(5, i => [ring(0.062 + i * 0.0062, 0.0085), i % 2 ? '#8f6a3a' : '#a47c46', [0, 0.01 + i * 0.0145, 0], [PI / 2, 0, 0]] as Part), [tube(0.084, 0.058, 0.066, 16), '#6e4f29', [0, 0.036, 0]], ...many(12, i => { const a = (i * PI) / 6; return [tube(0.0042, 0.0042, 0.075, 5), '#c09a5c', [cos(a) * 0.0835, 0.04, sin(a) * 0.0835], [sin(a) * 0.34, 0, -cos(a) * 0.34]] as Part }), [wire([[-0.09, 0.07, 0], [-0.075, 0.15, 0], [0, 0.185, 0], [0.075, 0.15, 0], [0.09, 0.07, 0]], 0.0058, 20), '#8f6a3a', [0, 0, 0]],
    [shaded(warp(tube(0.09, 0.087, 0.012, 24), v => { v.y += sin(Math.atan2(v.z, v.x) * 6) * 0.005 }), (x, _, z) => ((floor(x * 55 + 50) + floor(z * 55 + 50)) & 1 ? 1 : 0.45)), '#c9443a', [0, 0.073, 0]],
    ...laid(loaf(0.052, 0.024), [-0.026, 0.074, -0.026], [0, 0.5, 0.25]), ...laid(apple('#a8231f', '#d9a03a', 0.025), [0.046, 0.074, 0.026]), [slab([[0, 0], [0.05, 0.014], [0.05, -0.014]], 0.03, 0.002), '#f3d272', [-0.052, 0.092, 0.034], [PI / 2, 0, 0.15]], ...many(9, i => [ball(0.0088, 7), ['#5a2a6a', '#6e3b7e'][i % 2], [0.038 + (i % 3) * 0.0125, 0.082 + floor(i / 3) * 0.009, -0.034 + (i % 2) * 0.012 + floor(i / 3) * 0.004], undefined, 0, POLISH] as Part), [tube(0.0105, 0.0105, 0.075, 10), '#3f1521', [0.006, 0.12, -0.034], [-0.3, 0, -0.3], 0.1, WET],
  ],

  herbs: () => [
    ...many(20, i => { const a = i * 2.4, o = 0.006 + (i % 5) * 0.0085, h = 0.1 + (i % 6) * 0.0125; return [shaded(oval(0.0125, 0.034, 0.004, 7), (_, y) => 0.7 + (y + 0.034) * 9), ['#4c7a3c', '#6d9c4c', '#3f6a38', '#5f9149'][i % 4], [cos(a) * o * 1.35, h, sin(a) * o * 1.35], [sin(a) * 0.55, -a, -cos(a) * 0.55]] as Part }), ...many(7, i => [tube(0.0022, 0.0028, 0.1, 5), '#6a8a48', [cos(i * 0.9) * 0.011, 0.05, sin(i * 0.9) * 0.011], [-sin(i * 0.9) * 0.16, 0, cos(i * 0.9) * 0.16]] as Part),
    ...many(3, i => [ring(0.0135, 0.0032), STRING, [0, 0.053 + i * 0.0055, 0], [PI / 2, 0, 0]] as Part), ...both(i => [strap([[0, 0.058, 0.014], [i * 0.017, 0.066, 0.02], [i * 0.014, 0.05, 0.021], [0, 0.057, 0.016]], STRING, 0.0018)]), ...many(6, i => { const a = i * 1.05 + 0.3; return [ball(0.0068, 7), i % 2 ? '#b99be0' : '#e6dcf6', [cos(a) * 0.032, 0.162 + (i % 3) * 0.011, sin(a) * 0.032]] as Part }),
  ],
  glass: () => [
    // Three empty vials in a rack.
    ...[0.007, 0.062].map((y): Part => [box(0.15, 0.011, 0.05), y > 0.05 ? PALE : WOOD, [0, y, 0]]), ...both(i => [[box(0.011, 0.076, 0.05), WOOD, [i * 0.0745, 0.038, 0]]]),
    ...many(3, i => [[shaded(turned([[0.001, 0], [0.012, 0.004], [0.0155, 0.014], [0.0155, 0.088], [0.0125, 0.096], [0.0165, 0.1], [0.0115, 0.1], [0.001, 0.094]], 14), (_, y) => 0.75 + y * 3.5), '#b5d8d6', [(i - 1) * 0.045, 0.012, 0], undefined, 0.16, WET], glint((i - 1) * 0.045 - 0.006, 0.085, 0.0145, 0.014)] as Part[]),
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

  lucky_coin: () => lean([
    [turned([[0.001, 0], [0.056, 0], [0.059, 0.003], [0.059, 0.009], [0.056, 0.012], [0.05, 0.012], [0.049, 0.0095], [0.001, 0.0095]], 28), GOLD, [0, 0.06, -0.006], [PI / 2, 0, 0], 0, METAL], ...many(4, i => { const a = PI / 4 + i * PI / 2; return [oval(0.0135, 0.0135, 0.004, 10), '#f2cf74', [cos(a) * 0.0175, 0.063 + sin(a) * 0.0175, 0.0045], undefined, 0, METAL] as Part }), [wire([[0, 0.063, 0.005], [0.004, 0.04, 0.005], [0.012, 0.028, 0.005]], 0.0027, 8, 5), '#f2cf74', [0, 0, 0], undefined, 0, METAL], ...many(20, i => [ball(0.0021, 5), '#f2cf74', [cos(i * PI / 10) * 0.0445, 0.06 + sin(i * PI / 10) * 0.0445, 0.004], undefined, 0, METAL] as Part),
  ], -0.22),
  old_map: () => [
    [shaded(sheet(0.165, 0.003, 0.15, v => { v.y += v.x * v.x * 1.6 + sin(v.z * 30) * 0.002 }), (x, _, z) => 1 - (abs(x) + abs(z)) * 1.6), '#e2cb92', [0, 0.014, 0], [0.5, 0, 0]], ...both(i => [[tube(0.0115, 0.0115, 0.165, 12), '#c9ae72', [i * 0.083, 0.027, 0], [PI / 2 + 0.5, 0, 0]], [tube(0.0045, 0.0045, 0.167, 8), '#8a6f3e', [i * 0.083, 0.027, 0], [PI / 2 + 0.5, 0, 0]]]),
  ],
  music_box: () => [
    [box(0.142, 0.058, 0.1), '#6b2f22', [0, 0.036, 0], undefined, 0, POLISH], ...both(i => both(k => [[ball(0.0085, 8), GOLD, [i * 0.062, 0.007, k * 0.042], undefined, 0, METAL]])), [box(0.146, 0.006, 0.104), GOLD, [0, 0.0645, 0], undefined, 0, METAL], [box(0.128, 0.003, 0.086), '#3a1226', [0, 0.0685, 0]], ...laid([[box(0.142, 0.012, 0.1), '#7d3a2a', [0, 0.05, 0], [PI / 2, 0, 0], 0, POLISH], [box(0.116, 0.074, 0.002), '#8fb0bd', [0, 0.05, 0.007], undefined, 0.1, METAL]], [0, 0.066, -0.05], [-0.3, 0, 0]),
    // The dancer, and the drum that plays for her.
    [tube(0.015, 0.017, 0.007, 14), GOLD, [0.032, 0.073, 0.004], undefined, 0, METAL], [tube(0.0022, 0.0022, 0.02, 5), '#efd0b0', [0.032, 0.085, 0.004]], [turned([[0.001, 0.02], [0.021, 0], [0.019, 0.004], [0.0055, 0.022], [0.001, 0.036]], 14), '#f0a9c4', [0.032, 0.09, 0.004]], [ball(0.0068, 9), '#efd0b0', [0.032, 0.132, 0.004]], [ball(0.0045, 7), '#4a2a18', [0.032, 0.14, 0.002]], [new TorusGeometry(0.0135, 0.0019, 5, 14, PI), '#efd0b0', [0.032, 0.122, 0.004]],
    [tube(0.0115, 0.0115, 0.05, 14), GOLD, [-0.03, 0.08, 0.004], [0, 0, PI / 2], 0, METAL], ...many(8, i => [ball(0.0018, 5), BRIGHT, [-0.05 + i * 0.0057, 0.08 + cos(i * 1.9) * 0.0115, 0.004 + sin(i * 1.9) * 0.0115], undefined, 0, METAL] as Part), [tube(0.0028, 0.0028, 0.026, 6), GOLD, [0.083, 0.038, 0], [0, 0, PI / 2], 0, METAL], [tube(0.0028, 0.0028, 0.024, 6), GOLD, [0.094, 0.048, 0], undefined, 0, METAL], [ball(0.0062, 8), DARK, [0.094, 0.062, 0]], [slab([[0, 0.012], [0.01, 0], [0, -0.012], [-0.01, 0]], 0.004, 0.001), GOLD, [0, 0.036, 0.051], undefined, 0, METAL],
  ],
  silver_ring: () => [
    // In its box, open.
    [box(0.1, 0.04, 0.085), '#5b1f2c', [0, 0.02, 0]], [box(0.088, 0.008, 0.073), '#e8dcc2', [0, 0.04, 0]], ...laid([[box(0.1, 0.024, 0.085), '#5b1f2c', [0, 0.0425, 0], [PI / 2, 0, 0]], [box(0.084, 0.07, 0.003), '#e8dcc2', [0, 0.0425, 0.012]]], [0, 0.04, -0.046], [-0.32, 0, 0]), [box(0.103, 0.005, 0.088), GOLD, [0, 0.036, 0], undefined, 0, METAL],
    [new TorusGeometry(0.0265, 0.0052, 9, 26), '#e6edf2', [0, 0.066, 0.004], [0, 0.25, 0], 0, METAL], [tube(0.0075, 0.0045, 0.009, 8), '#e6edf2', [0, 0.0965, 0.004], undefined, 0, METAL], [flatly(turned([[0.001, 0], [0.0135, 0.012], [0.009, 0.019], [0.001, 0.019]], 8).toNonIndexed()), '#6fc7ff', [0, 0.099, 0.004], undefined, 0.65, WET],
  ],
  carved_idol: () => [
    [turned([[0.001, 0], [0.056, 0], [0.056, 0.012], [0.046, 0.018], [0.046, 0.028], [0.001, 0.028]], 8), '#4b463f', [0, 0, 0]], [worn(warp(oval(0.047, 0.058, 0.038, 14), v => { v.x *= 1 - v.y * 2 }), -0.05, 0.05, 0.55), '#94876b', [0, 0.074, 0]], [worn(box(0.084, 0.072, 0.062), -0.036, 0.036, 0.75), '#a39675', [0, 0.151, 0]], ...both(i => [[box(0.03, 0.009, 0.01), '#7b6f56', [i * 0.021, 0.176, 0.032], [0, 0, i * 0.22]], [oval(0.0105, 0.0085, 0.005, 9), '#ffb347', [i * 0.021, 0.163, 0.0315], undefined, 1.5],
      [wire([[i * 0.043, 0.105, 0.005], [i * 0.062, 0.082, 0.014], [i * 0.042, 0.066, 0.038], [i * 0.012, 0.07, 0.044]], 0.0085, 12, 7), '#8a7d62', [0, 0, 0]], [oval(0.02, 0.013, 0.027, 9), '#8a7d62', [i * 0.028, 0.036, 0.023]], [slab([[0, -0.014], [i * 0.017, 0.004], [i * 0.012, 0.022], [0, 0.014]], 0.014, 0.003), '#8a7d62', [i * 0.041, 0.155, 0]]]),
    [slab([[-0.007, 0.014], [0.007, 0.014], [0.0115, -0.012], [-0.0115, -0.012]], 0.014, 0.003), '#8a7d62', [0, 0.149, 0.034]], [box(0.046, 0.0125, 0.005), INK, [0, 0.128, 0.0305]], ...many(5, i => [box(0.0056, 0.0075, 0.006), CREAM, [(i - 2) * 0.0086, 0.1305, 0.0315]] as Part), ...many(3, i => [slab([[-0.011, 0], [0.011, 0], [0.007, 0.025 + (i === 1 ? 0.012 : 0)], [-0.007, 0.025 + (i === 1 ? 0.012 : 0)]], 0.022, 0.003), i === 1 ? '#a5563c' : '#7b6f56', [(i - 1) * 0.026, 0.185, 0]] as Part), gem(0.0105, '#4fd0a0', [0, 0.09, 0.041], 0.7),
  ],
  spyglass: () => [
    ...many(3, i => { const a = i * 2.094 + PI / 6; return [tube(0.0038, 0.0045, 0.092, 6), WOOD, [cos(a) * 0.021, 0.042, sin(a) * 0.021], [-sin(a) * 0.45, 0, cos(a) * 0.45]] as Part }), [ball(0.0115, 9), BRASS, [0, 0.086, 0], undefined, 0, METAL],
    ...laid([[tube(0.0235, 0.021, 0.078, 16), '#6b2f22', [0, 0.045, 0]], [tube(0.0175, 0.0165, 0.06, 14), GOLD, [0, -0.02, 0], undefined, 0, METAL], [tube(0.0128, 0.012, 0.052, 14), GOLD, [0, -0.068, 0], undefined, 0, METAL], [turned([[0.012, 0], [0.018, 0.003], [0.018, 0.01], [0.012, 0.014]], 14), BLACK, [0, -0.103, 0]], ...[[0.0855, 0.027], [0.0065, 0.0238], [-0.05, 0.0186]].map(([y, r]): Part => [tube(r, r, 0.0085, 18), BRASS, [0, y, 0], undefined, 0, METAL]), [oval(0.0215, 0.005, 0.0215, 14), '#9fd8ee', [0, 0.0885, 0], undefined, 0.35, WET], ...many(2, i => [ring(0.0232, 0.0016), GOLD, [0, 0.03 + i * 0.03, 0], [PI / 2, 0, 0], 0, METAL] as Part)], [0, 0.108, 0], [1.2, 0, 0]),
  ],
  star_chart: () => lean([
    [box(0.17, 0.165, 0.004), '#16204a', [0, 0.1, 0], undefined, 0.12], ...both(i => [[tube(0.0085, 0.0085, 0.186, 10), WOOD, [0, 0.1 + i * 0.086, 0.002], [0, 0, PI / 2]], ...both(k => [[ball(0.0125, 9), GOLD, [k * 0.097, 0.1 + i * 0.086, 0.002], undefined, 0, METAL] as Part])]), [ring(0.066, 0.0013), '#8d7a3e', [0, 0.1, 0.003], undefined, 0.3], [ring(0.043, 0.0011), '#8d7a3e', [0, 0.1, 0.003], undefined, 0.3],
    // One constellation, and a crescent moon.
    ...((): Part[] => { const at: P2[] = [[-0.056, 0.062], [-0.034, 0.088], [-0.006, 0.08], [0.02, 0.104], [0.014, 0.138], [0.05, 0.146], [0.056, 0.112]]; return [...at.map(([x, y], i): Part => [flatly(new IcosahedronGeometry(i % 3 ? 0.0042 : 0.0062, 0)), '#ffe9a0', [x, y, 0.0045], undefined, 1.4]), ...at.slice(1).map(([x, y], i): Part => { const [u, v] = at[i], n = hypot(x - u, y - v); return [box(n, 0.0011, 0.0011), '#c9b56a', [(x + u) / 2, (y + v) / 2, 0.0035], [0, 0, Math.atan2(y - v, x - u)], 0.6] })] })(),
    [slab([[0, 0.016], [-0.012, 0.0115], [-0.017, 0], [-0.012, -0.0115], [0, -0.016], [-0.0065, -0.008], [-0.009, 0], [-0.0065, 0.008]], 0.003, 0.0005), '#f6ecc4', [-0.04, 0.138, 0.0035], undefined, 0.9], ...many(7, i => [ball(0.0019, 5), '#dfe8ff', [((i * 37) % 13 - 6) * 0.0115, 0.045 + ((i * 53) % 11) * 0.0105, 0.0035], undefined, 1] as Part),
  ]),
  jade_mask: () => lean([
    [shaded(warp(oval(0.068, 0.09, 0.04, 20), v => { if (v.y < 0) v.x *= 1 + v.y * 3.2; if (v.z < 0) v.z *= 0.25 }), (x, y, z) => mix('#2c7a58', '#7fd0a0', 0.3 + z * 9 + sin(x * 90 + y * 60) * 0.1)), '#ffffff', [0, 0.1, 0], undefined, 0.05, WET], [slab([[-0.0065, 0.034], [0.0065, 0.034], [0.0145, -0.004], [0, -0.01], [-0.0145, -0.004]], 0.02, 0.005), '#6cc493', [0, 0.094, 0.043], [-0.12, 0, 0], 0, WET],
    ...both(i => [[warp(oval(0.0195, 0.0105, 0.006, 12), v => { v.y += v.x * i * 0.25 }), INK, [i * 0.029, 0.118, 0.0345], [0, i * 0.35, 0]], [wire([[i * 0.008, 0.137, 0.042], [i * 0.028, 0.143, 0.037], [i * 0.052, 0.132, 0.022]], 0.0042, 10, 6), GOLD, [0, 0, 0], undefined, 0, METAL], [wire([[i * 0.02, 0.098, 0.041], [i * 0.036, 0.088, 0.034], [i * 0.033, 0.072, 0.031]], 0.0024, 9, 5), GOLD, [0, 0, 0], undefined, 0, METAL], [oval(0.0095, 0.021, 0.0095, 9), '#3f9670', [i * 0.066, 0.105, 0.002], undefined, 0, WET], [ring(0.0105, 0.0027), GOLD, [i * 0.069, 0.075, 0.004], undefined, 0, METAL]]),
    [oval(0.0205, 0.0068, 0.006, 11), INK, [0, 0.063, 0.0345]], [wire([[-0.022, 0.066, 0.034], [0, 0.071, 0.041], [0.022, 0.066, 0.034]], 0.0026, 9, 5), '#6cc493', [0, 0, 0], undefined, 0, WET], ...many(5, i => { const a = (i - 2) * 0.36; return [slab([[-0.0085, 0], [0.0085, 0], [0.0055, 0.026], [0, 0.034 - abs(i - 2) * 0.004], [-0.0055, 0.026]], 0.007, 0.002), i % 2 ? '#c43b4a' : GOLD, [sin(a) * 0.055, 0.103 + cos(a) * 0.073, 0.004], [0, 0, -a], 0, i % 2 ? POLISH : METAL] as Part }), gem(0.0085, '#ff6a5e', [0, 0.159, 0.036], 0.6),
  ]),
  dragon_scale: () => lean([
    // Plates that lie over each other, hot at the root.
    ...many(5, i => { const k = 1 - i * 0.165; return [shaded(warp(slab([[0, 0], [0.05, 0.04], [0.077, 0.1], [0.064, 0.152], [0.03, 0.178], [0, 0.188], [-0.03, 0.178], [-0.064, 0.152], [-0.077, 0.1], [-0.05, 0.04]].map(([x, y]): P2 => [x * k, y * k]), 0.011, 0.003), v => { v.z -= v.x * v.x * 2.6 }), (_, y) => mix(['#d8502a', '#a52a26', '#8c1f26', '#74182a', '#5d1428'][4 - i], '#3a0c1a', (y / 0.19) * 0.75)), '#ffffff', [0, 0.003, i * 0.0062], undefined, i > 2 ? 0.35 : 0.08, WET] as Part }),
    [slab([[-0.0025, 0.004], [0.0025, 0.004], [0.0012, 0.105], [-0.0012, 0.105]], 0.004, 0.0005), '#ffb25a', [0, 0, 0.0325], undefined, 1.6], ...both(i => many(3, k => [box(0.0014, 0.03, 0.002), '#ff9a4a', [i * (0.008 + k * 0.001), 0.034 + k * 0.022, 0.0315], [0, 0, -i * 0.75], 1.2] as Part)),
  ], -0.2),
  crown_shard: () => [
    // Half a crown on a cushion, broken off at both ends.
    [sheet(0.17, 0.036, 0.13, v => { const k = 1 - (abs(v.x) / 0.085) ** 3 * 0.35 * (abs(v.z) / 0.065) ** 2; v.y *= k * 1.15 }, 8, 6, 2), '#5a2148', [0, 0.019, 0]], ...both(i => both(k => [[ball(0.0085, 8), GOLD, [i * 0.082, 0.016, k * 0.061], undefined, 0, METAL]])),
    ...laid([[new LatheGeometry([[0.062, 0], [0.066, 0.003], [0.066, 0.026], [0.062, 0.029], [0.059, 0.026], [0.059, 0.003], [0.062, 0]].map(p => new Vector2(...(p as P2))), 22, -1.9, 3.8), GOLD, [0, 0, 0], undefined, 0, METAL], ...[0.003, 0.026].map((y): Part => [new TorusGeometry(0.0655, 0.0032, 6, 24, 3.8), '#f2cf74', [0, y, 0], [PI / 2, 0, -PI / 2 + 1.9 - 3.8 + PI], 0, METAL]),
      ...many(5, i => { const a = (i - 2) * 0.78, tall = i === 2 ? 0.062 : i % 2 ? 0.034 : 0.048, x = sin(a) * 0.0625, z = cos(a) * 0.0625; return [[slab([[-0.0175, 0], [0.0175, 0], [0.006, tall * 0.55], [0, tall], [-0.006, tall * 0.55]], 0.006, 0.0015), GOLD, [x, 0.025, z], [0, a, 0], 0, METAL], [ball(i % 2 ? 0.0052 : 0.007, 8), i % 2 ? '#f4ead8' : '#f2cf74', [x, 0.027 + tall, z], undefined, 0, i % 2 ? WET : METAL], gem(i % 2 ? 0.0066 : 0.0095, ['#4f9dff', '#c43b4a', '#c43b4a', '#4f9dff', '#4fd07a'][i], [sin(a) * 0.068, 0.0145, cos(a) * 0.068], 0.55)] as Part[] })], [0, 0.036, -0.022], [0.1, 0, 0.07]),
  ],
}
// The map's ink lies on the same slope as its paper.
const paper = MADE.old_map
MADE.old_map = () => {
  const on = (x: number, z: number, w: number, d: number, colour: string, turn = 0): Part => [box(w, 0.0012, d), colour, [x, 0.0032 + x * x * 1.6 + sin(z * 30) * 0.002, z], [0, turn, x * 3]]
  const ink = laid([...many(7, i => on(-0.052 + i * 0.0135, 0.034 - i * 0.009 + sin(i * 1.4) * 0.011, 0.0085, 0.0028, '#8c2f2b', 0.5)), on(0.048, -0.036, 0.026, 0.0055, '#b3202c', 0.8), on(0.048, -0.036, 0.026, 0.0055, '#b3202c', -0.8), ...many(3, i => [cone(0.0085, 0.011, 4), '#6d5a34', [-0.045 + i * 0.015, 0.007, -0.038 + (i % 2) * 0.012]] as Part), ...many(4, i => on(0.024 + i * 0.013, 0.042 + (i % 2) * 0.008, 0.011, 0.0022, '#4f7486')), [ring(0.0085, 0.0014), '#6d5a34', [-0.045, 0.008, 0.052], [PI / 2, 0, 0]]], [0, 0.014, 0], [0.5, 0, 0])
  return laid([...paper(), ...ink], [0, 0.034, 0])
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
export const ITEM_IDS = Object.keys(MADE)
let plain = false
/** Low graphics put rougher models on shelves, stalls and in crates. Returns whether that changed, so what stands there can be built again. */
export function rougher(on: boolean): boolean { const changed = plain !== on; plain = on; return changed }
export function goods(id: string, rough = plain): BufferGeometry {
  const key = rough ? `${id} rough` : id
  let g = cache.get(key)
  if (!g) {
    detail.rough = rough
    try { cache.set(key, (g = build(MADE[id]()))) } finally { detail.rough = false }
  }
  return g
}
