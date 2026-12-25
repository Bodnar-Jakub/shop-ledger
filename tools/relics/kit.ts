import * as THREE from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
export { THREE }
export type V = [number, number, number]
export type Mat = THREE.Material

let seed = 7
export const reseed = (n: number) => { seed = n * 7919 + 13 }
export const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
export const ran = (a: number, b: number) => a + rnd() * (b - a)

// Noise and the pictures made from it
const cell = (x: number, y: number, z: number) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32 }
const ease = (t: number) => t * t * (3 - 2 * t), mix = (a: number, b: number, t: number) => a + (b - a) * t
export function noise(x: number, y: number, z = 0): number {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = ease(x - X), v = ease(y - Y), w = ease(z - Z)
  const c = (i: number, j: number, k: number) => cell(X + i, Y + j, Z + k)
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w)
}
export const fbm = (x: number, y: number, z = 0) => noise(x, y, z) * 0.53 + noise(x * 2.1, y * 2.1, z * 2.1 + 9) * 0.27 + noise(x * 4.3, y * 4.3, z * 4.3 + 5) * 0.13 + noise(x * 8.7, y * 8.7, z * 8.7) * 0.07
export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, colour = true): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t
}
export const field = (n: number, f: (u: number, v: number) => number | V, colour = false) => canvas(n, n, g => {
  const d = g.createImageData(n, n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const r = f(x / n, y / n), p = typeof r === 'number' ? [r, r, r] : r, i = (y * n + x) * 4; for (let k = 0; k < 3; k++) d.data[i + k] = Math.max(0, Math.min(255, p[k] * 255)); d.data[i + 3] = 255 }
  g.putImageData(d, 0, 0)
}, colour)
const hammered = field(256, (u, v) => 0.35 + 0.5 * fbm(u * 9, v * 9)), grit = field(256, (u, v) => fbm(u * 26, v * 26)), wear = field(256, (u, v) => 0.45 + 0.75 * fbm(u * 6, v * 6))
const grain = field(256, (u, v) => { const a = fbm(u * 14 + fbm(u * 2, v * 2) * 1.5, v * 1.3), l = 0.55 + 0.45 * Math.sin(a * 34); return 0.42 + 0.58 * (a * 0.6 + l * 0.4) }, true)
const hide = field(256, (u, v) => { const a = noise(u * 38, v * 38), b = noise(u * 19 + 4, v * 19); return 0.3 + 0.7 * Math.min(1, Math.abs(a - 0.5) * 3 * b + 0.3) })
const weave = field(128, (u, v) => 0.5 + 0.25 * Math.sin(u * 200) + 0.25 * Math.sin(v * 200))
/** Glowing cracks: where the two nearest points of a scatter are as far away. */
export const cracks = (n: number, width = 0.05) => { const p = Array.from({ length: n }, () => [rnd(), rnd()]); return field(256, (u, v) => { let a = 9, b = 9; const x = u + (fbm(u * 9, v * 9) - 0.5) * 0.12, y = v + (fbm(u * 9 + 5, v * 9) - 0.5) * 0.12; for (const [s, t] of p) for (const o of [-1, 0, 1]) { const d = Math.hypot(x - s - o, y - t); if (d < a) { b = a; a = d } else if (d < b) b = d } return Math.max(0, 1 - (b - a) / width) ** 1.6 }) }

const M = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, ...o })
export const metal = (color: string, roughness = 0.3, bumpScale = 0.6, o: THREE.MeshPhysicalMaterialParameters = {}) => M({ color, metalness: 1, roughness, roughnessMap: wear, bumpMap: hammered, bumpScale, ...o })
export const gold = metal('#f2b63c', 0.27, 0.5), brass = metal('#b98236', 0.42, 1), silver = metal('#dfe4ea', 0.24, 0.4), steel = metal('#a9b2bd', 0.32, 0.5), iron = metal('#5d5f66', 0.62, 2.2), dark = metal('#33333a', 0.66, 2.4), copper = metal('#c0683c', 0.36, 0.8)
export const bone = M({ color: '#e6d3a6', roughness: 0.52, bumpMap: grit, bumpScale: 1.1, sheen: 0.4, sheenColor: new THREE.Color('#fff1cf'), clearcoat: 0.25, clearcoatRoughness: 0.5 })
export const wood = (color = '#a9692f', o: THREE.MeshPhysicalMaterialParameters = {}) => M({ color, map: grain, roughness: 0.55, bumpMap: grain, bumpScale: 1.6, clearcoat: 0.25, clearcoatRoughness: 0.4, ...o })
export const leather = (color: string) => M({ color, roughness: 0.58, bumpMap: hide, bumpScale: 1.8, clearcoat: 0.2, clearcoatRoughness: 0.5 })
export const cloth = (color: string, o: THREE.MeshPhysicalMaterialParameters = {}) => M({ color, roughness: 0.92, bumpMap: weave, bumpScale: 0.6, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.35), ...o })
export const rock = (color: string, o: THREE.MeshPhysicalMaterialParameters = {}) => M({ color, roughness: 0.75, bumpMap: grit, bumpScale: 2, ...o })
export const gem = (color: string) => M({ color, roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03, emissive: color, emissiveIntensity: 0.35, flatShading: true, envMapIntensity: 1.8 })
export const wet = (color: string, o: THREE.MeshPhysicalMaterialParameters = {}) => M({ color, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.12, bumpMap: grit, bumpScale: 0.7, ...o })
export const glass = (color = '#cfe6ee', opacity = 0.22) => M({ color, roughness: 0.03, clearcoat: 1, transparent: true, opacity, envMapIntensity: 2.4, side: THREE.FrontSide, depthWrite: false })
export const glow = (color: string, k = 2.2) => M({ color: '#000', emissive: color, emissiveIntensity: k, roughness: 1 })
export const pit = M({ color: '#0b0605', roughness: 1 })
export const paint = (map: THREE.Texture, o: THREE.MeshPhysicalMaterialParameters = {}) => M({ map, roughness: 0.6, ...o })
export const own = M

// Building
export class Thing extends THREE.Group {
  put(geo: THREE.BufferGeometry, mat: Mat, at: V = [0, 0, 0], turn: V = [0, 0, 0], size: V | number = 1): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat); m.position.set(...at); m.rotation.set(...turn); typeof size === 'number' ? m.scale.setScalar(size) : m.scale.set(...size)
    m.castShadow = !mat.transparent; m.receiveShadow = !mat.transparent; this.add(m); return m
  }
  group(at: V = [0, 0, 0], turn: V = [0, 0, 0], size = 1): Thing { const g = new Thing(); g.position.set(...at); g.rotation.set(...turn); g.scale.setScalar(size); this.add(g); return g }
}
export const ball = (r = 1, n = 40) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7))
export const box = (x: number, y: number, z: number, r = 0.05) => new RoundedBoxGeometry(x, y, z, 5, Math.min(r, x / 2.01, y / 2.01, z / 2.01))
export const rod = (a: number, b: number, h: number, n = 48) => new THREE.CylinderGeometry(a, b, h, n)
export const ring = (r: number, t: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 18, 72, arc)
export const spike = (r: number, h: number, n = 20) => new THREE.ConeGeometry(r, h, n)
export const jewel = (r: number) => new THREE.OctahedronGeometry(r, 0)
/** Turned on a lathe. Points are [radius, height]; `smooth` runs a curve through them. */
export const turned = (p: [number, number][], smooth = true, arc = Math.PI * 2) => { const v = p.map(([x, y]) => new THREE.Vector2(x, y)); return new THREE.LatheGeometry(smooth ? new THREE.SplineCurve(v).getPoints(p.length * 9) : v, 84, 0, arc) }
export const line = (p: V[], closed = false) => new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q)), closed, 'centripetal')
/** A rope or a limb along a curve, with a radius that may change on the way. */
export function limb(p: V[], r: number | ((t: number) => number), closed = false, sides = 16, n = 110): THREE.BufferGeometry {
  const c = line(p, closed), g = new THREE.TubeGeometry(c, n, 1, sides, closed), a = g.attributes.position, f = typeof r === 'number' ? () => r : r, v = new THREE.Vector3()
  for (let i = 0; i <= n; i++) { const o = c.getPointAt(closed ? (i % n) / n : i / n), k = f(i / n); for (let j = 0; j <= sides; j++) { const q = i * (sides + 1) + j; v.fromBufferAttribute(a, q).sub(o).multiplyScalar(k).add(o); a.setXYZ(q, v.x, v.y, v.z) } }
  g.computeVertexNormals(); return g
}
/** A flat outline, given as an SVG path with y up, cut out with soft edges. */
export function cut(path: string, depth = 0.15, bevel = 0.04, curve = 28, hole = ''): THREE.ExtrudeGeometry {
  const read = (d: string) => new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths.flatMap(q => SVGLoader.createShapes(q)), shapes = read(path)
  if (hole) shapes[0].holes = read(hole).map(s => new THREE.Path(s.getPoints(curve)))
  const g = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 6, curveSegments: curve }); g.translate(0, 0, -depth / 2); return g
}
export function bend<T extends THREE.BufferGeometry>(g: T, f: (v: THREE.Vector3) => void): T { const a = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); f(v); a.setXYZ(i, v.x, v.y, v.z) } g.computeVertexNormals(); return g }
export const rough = <T extends THREE.BufferGeometry>(g: T, by: number, k = 2) => bend(g, v => { const n = 1 + (fbm(v.x * k + 7, v.y * k + 3, v.z * k + 5) - 0.5) * by; v.multiplyScalar(n) })
/** A round body, pushed out or in around some points. */
export const sculpt = (dents: [V, number, number][], detail = 34) => bend(new THREE.IcosahedronGeometry(1, detail), v => { const o = v.clone(); for (const [p, r, by] of dents) { const d = o.distanceTo(new THREE.Vector3(...p)); v.addScaledVector(o, by * Math.exp(-((d / r) ** 2))) } })
/** Broken stone with flat faces. */
export const shard = (r = 1, by = 0.6) => { const g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed(); return rough(g, by, 1.7) }
/** Tongues of fire, light at the foot. */
export function fire(t: Thing, at: V, h: number, w: number): void {
  const g = t.group(at)
  for (const [k, a, b, o] of [[1, '#ffb545', '#d8330d', 0.72], [0.72, '#ffd970', '#ff7a1c', 0.85], [0.42, '#fffbe0', '#ffd04f', 1]] as const) for (let i = 0; i < (k === 1 ? 4 : k > 0.5 ? 3 : 1); i++) {
    const far = i ? w * 0.42 : 0, ang = i * 2.2 + 0.6, tall = h * k * (i ? 0.66 : 1), geo = turned([[0.001, 0], [w * k * (i ? 0.33 : 0.5), tall * 0.17], [w * k * (i ? 0.27 : 0.42), tall * 0.4], [w * k * 0.13, tall * 0.74], [0.001, tall]])
    bend(geo, v => { const s = v.y / tall; v.x += Math.sin(s * 4.6 + i * 2) * w * 0.17 * s; v.z += Math.cos(s * 3.7 + i) * w * 0.1 * s })
    const col = new Float32Array(geo.attributes.position.count * 3), A = new THREE.Color(a), B = new THREE.Color(b), C = new THREE.Color()
    for (let q = 0; q < col.length / 3; q++) { C.lerpColors(A, B, Math.min(1, geo.attributes.position.getY(q) / tall)); col.set([C.r, C.g, C.b], q * 3) }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: k < 0.5, toneMapped: false }), x = g.put(geo, m, [Math.cos(ang) * far, 0, Math.sin(ang) * far]); x.renderOrder = k < 0.5 ? 1 : 2
  }
  const l = new THREE.PointLight('#ff8a2e', 5 * h, 6); l.position.set(0, h * 0.5, w * 0.8); g.add(l)
}
