import { Bone, BufferAttribute, BufferGeometry, Matrix4, type Object3D, Quaternion, Skeleton, SkinnedMesh, Sphere, type Material, Vector3 } from 'three'
import { build, type Part } from './models'

/** Shapes that bend, and the joints that bend them. Figures face +z and stand at the origin. */
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'lids', 'gaze', 'browL', 'browR', 'cornerL', 'cornerR', 'cape', 'upperL', 'foreL', 'handL', 'fingersL', 'upperR', 'foreR', 'handR', 'fingersR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'eyeL', 'eyeR', 'skirt', 'locks'] as const
export type BoneName = (typeof BONES)[number]
/** How much each bone moves a point. */
export type Pull = [BoneName, number][]
export type Weigh = (x: number, y: number, z: number) => Pull
export type P3 = [number, number, number]

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const ramp = (from: number, to: number, x: number) => { const t = clamp01((x - from) / (to - from)); return t * t * (3 - 2 * t) }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Where the joints of a body are. */
export interface Frame { hipX: number; hipY: number; thigh: number; shin: number; ankle: number; spineY: number; chestY: number; shX: number; shY: number; upper: number; fore: number; neckY: number; headY: number; /** Middle of the head. */ faceY: number; face: { eyeX: number; eyeY: number; eyeZ: number; mouthY: number; mouthZ: number; browY: number } }

/** Sets how strongly each bone pulls on every point of a shape. Four bones at most. */
export function weigh(g: BufferGeometry, by: Weigh): BufferGeometry {
  const p = g.getAttribute('position'), index = new Uint16Array(p.count * 4), weight = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) {
    const all = by(p.getX(i), p.getY(i), p.getZ(i)).filter(([, w]) => w > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = all.reduce((a, [, w]) => a + w, 0)
    all.forEach(([b, w], k) => { index[i * 4 + k] = BONES.indexOf(b); weight[i * 4 + k] = w / sum })
  }
  g.setAttribute('skinIndex', new BufferAttribute(index, 4))
  g.setAttribute('skinWeight', new BufferAttribute(weight, 4))
  return g
}
/** Hard things move with one bone. */
export const stiff = (bone: BoneName, parts: Part[]): Part[] => parts.map(p => {
  const [g, color, at, turn, own] = p
  return [weigh(g, () => [[bone, 1]]), color, at, turn, own]
})
/** Light and dark laid over a shape's colour. */
export function shade(g: BufferGeometry, by: (x: number, y: number, z: number) => number | P3): BufferGeometry {
  const p = g.getAttribute('position'), a = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const c = by(p.getX(i), p.getY(i), p.getZ(i)); a.set(typeof c === 'number' ? [c, c, c] : c, i * 3) }
  g.setAttribute('color', new BufferAttribute(a, 3))
  return g
}

/** A sheet of points, `rows` upward and `cols` around, joined into smooth triangles. */
export function sheet(rows: number, cols: number, closed: boolean, at: (row: number, col: number) => P3, keep?: (row: number, col: number) => boolean): BufferGeometry {
  const spots = new Float32Array(rows * cols * 3), faces: number[] = [], wide = closed ? cols : cols - 1
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) spots.set(at(r, c), (r * cols + c) * 3)
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < wide; c++) {
    const d = (c + 1) % cols, i = [r * cols + c, r * cols + d, (r + 1) * cols + c, (r + 1) * cols + d]
    if (keep && ![[r, c], [r, d], [r + 1, c], [r + 1, d]].some(([a, b]) => keep(a, b))) continue
    faces.push(i[0], i[1], i[2], i[1], i[3], i[2])
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(spots, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

/** One level of a rounded shape: height, half width, depth to the front and back, and how far its middle is shifted. */
export type Level = [y: number, rx: number, front: number, back: number, x?: number, z?: number]
/** Runs a smooth line through the levels, so a few numbers make a whole body. */
export function between(levels: Level[], y: number): Level {
  if (y <= levels[0][0]) return levels[0]
  if (y >= levels.at(-1)![0]) return levels.at(-1)!
  let i = 0
  while (levels[i + 1][0] < y) i++
  const a = levels[Math.max(0, i - 1)], b = levels[i], c = levels[i + 1], d = levels[Math.min(levels.length - 1, i + 2)], long = c[0] - b[0], t = (y - b[0]) / long
  const one = (k: number) => {
    const [p, q, r, s] = [a, b, c, d].map(l => l[k] ?? 0), m0 = i ? ((r - p) / (c[0] - a[0])) * long : r - q, m1 = d === c ? r - q : ((s - q) / (d[0] - b[0])) * long
    return (2 * t ** 3 - 3 * t * t + 1) * q + (t ** 3 - 2 * t * t + t) * m0 + (3 * t * t - 2 * t ** 3) * r + (t ** 3 - t * t) * m1
  }
  return [y, one(1), one(2), one(3), one(4), one(5)]
}
const spot = ([y, rx, f, b, x = 0, z = 0]: Level, a: number, more = 0): P3 => { const s = Math.sin(a), c = Math.cos(a); return [x + s * (rx + more), y, z + c * ((c > 0 ? f : b) + more)] }
/** A closed, rounded shape through its levels, from the lowest up. */
export function loft(levels: Level[], around = 16, steps = 10): BufferGeometry {
  const low = levels[0][0], high = levels.at(-1)![0], rows = steps + 3
  return sheet(rows, around, true, (r, c) => {
    const l = between(levels, low + (high - low) * clamp01((r - 1) / steps)), a = (c / around) * Math.PI * 2
    // The first and last rows close the ends.
    return r === 0 || r === rows - 1 ? [l[4] ?? 0, l[0], l[5] ?? 0] : spot(l, a)
  })
}
/** Cloth lying over a body, from one height to another and from one side around to the other. */
export function wrap(body: Level[], y0: number, y1: number, off: number | ((y: number, a: number) => number), from = -Math.PI, to = Math.PI, around = 16, steps = 6): BufferGeometry {
  const closed = to - from > 6.28
  return sheet(steps + 1, closed ? around : around + 1, closed, (r, c) => {
    const y = lerp(y0, y1, r / steps), a = lerp(from, to, c / around)
    return spot(between(body, y), a, typeof off === 'number' ? off : off(y, a))
  })
}

/** Where the colours of `dye` start among the numbers of the bones. */
export const DYES = BONES.length * 16
/** A skeleton in its resting pose, with arms hanging straight down. */
export class Rig {
  readonly bone = {} as Record<BoneName, Bone>
  readonly root = new Bone()
  constructor(readonly frame: Frame) {
    const f = frame, b = this.bone
    for (const n of BONES) { b[n] = new Bone(); b[n].name = n }
    const put = (n: BoneName, on: Object3D, x: number, y: number, z = 0) => { b[n].position.set(x, y, z); on.add(b[n]) }
    put('hips', this.root, 0, f.hipY); put('spine', b.hips, 0, f.spineY - f.hipY); put('chest', b.spine, 0, f.chestY - f.spineY)
    put('neck', b.chest, 0, f.neckY - f.chestY); put('head', b.neck, 0, f.headY - f.neckY); put('cape', b.chest, 0, f.shY - f.chestY, -0.08)
    const { face: q } = f
    put('jaw', b.head, 0, q.eyeY - f.headY - 0.03, 0.01); put('lids', b.head, 0, q.eyeY - f.headY, q.eyeZ); put('gaze', b.head, 0, q.eyeY - f.headY, q.eyeZ)
    // Real eyeballs, the lower part of a skirt, and long hair.
    put('eyeL', b.head, q.eyeX, q.eyeY - f.headY, q.eyeZ); put('eyeR', b.head, -q.eyeX, q.eyeY - f.headY, q.eyeZ); put('skirt', b.hips, 0, 0); put('locks', b.head, 0, 0.02, -0.03)
    for (const [side, i] of [['L', 1], ['R', -1]] as const) {
      put(`brow${side}`, b.head, i * q.eyeX, q.browY - f.headY, q.eyeZ); put(`corner${side}`, b.head, i * 0.02, q.mouthY - f.headY, q.mouthZ)
      put(`upper${side}`, b.chest, i * f.shX, f.shY - f.chestY); put(`fore${side}`, b[`upper${side}`], 0, -f.upper); put(`hand${side}`, b[`fore${side}`], 0, -f.fore); put(`fingers${side}`, b[`hand${side}`], 0, -0.075)
      put(`thigh${side}`, b.hips, i * f.hipX, 0); put(`shin${side}`, b[`thigh${side}`], 0, -f.thigh); put(`foot${side}`, b[`shin${side}`], 0, -f.shin)
    }
  }
  /** One mesh for the whole figure, which is one thing to draw. */
  skin(parts: Part[], material: Material): SkinnedMesh {
    const m = this.wear(build(parts), material)
    m.add(this.root)
    return m
  }
  private skeleton: Skeleton | null = null
  /** Colours of this one figure, for materials that look them up: they lie behind the bones in the same small picture, so a hundred people can share one shape and one material. */
  dye(colours: (readonly number[])[]): void {
    const s = this.skeleton!
    s.computeBoneTexture()
    colours.forEach((c, i) => s.boneMatrices!.set(c, DYES + i * 4))
  }
  /** A shape that moves with the bones. The first one must also carry `root`. Shared shapes are not disposed with the figure unless you do so. */
  wear(g: BufferGeometry, material: Material | Material[]): SkinnedMesh {
    const m = new SkinnedMesh(g, material)
    if (!this.skeleton) { this.root.updateMatrixWorld(true); this.skeleton = new Skeleton(BONES.map(n => this.bone[n])) }
    m.bind(this.skeleton, new Matrix4())
    // Roomy enough for any pose, and never worked out again.
    m.boundingSphere = new Sphere(new Vector3(0, 1, 0), 1.7)
    g.boundingSphere ??= m.boundingSphere
    m.castShadow = m.receiveShadow = true
    if (!Array.isArray(material) && material.userData.bright) m.castShadow = false
    return m
  }
}

const D = new Vector3(), U = new Vector3(), W = new Vector3(), X = new Vector3(), Z = new Vector3(), M = new Matrix4()
/** Bends a two-part limb so that its end reaches a spot, given from its parent. `side` 1 bends like a knee, -1 like an elbow. Returns how far short it fell. */
export function reach(upper: Bone, lower: Bone, long: number, short: number, x: number, y: number, z: number, pole: Vector3, side: 1 | -1): number {
  D.set(x, y, z).sub(upper.position)
  const want = D.length(), far = Math.min(long + short - 0.0005, Math.max(Math.abs(long - short) + 0.01, want))
  U.copy(D).multiplyScalar(1 / Math.max(want, 1e-6))
  W.copy(pole).addScaledVector(U, -pole.dot(U))
  if (W.lengthSq() < 1e-8) W.set(0, 0, 1)
  W.normalize()
  const cos = (long * long + far * far - short * short) / (2 * long * far), sin = Math.sqrt(Math.max(0, 1 - cos * cos))
  // The upper part points along this, and its front stays in the plane of the bend.
  D.copy(U).multiplyScalar(cos).addScaledVector(W, sin).normalize()
  Z.copy(W).addScaledVector(D, -W.dot(D)).normalize().multiplyScalar(side)
  D.negate()
  X.crossVectors(D, Z)
  upper.quaternion.setFromRotationMatrix(M.makeBasis(X, D, Z))
  lower.rotation.set(side * (Math.PI - Math.acos(Math.min(1, Math.max(-1, (long * long + short * short - far * far) / (2 * long * short))))), 0, 0)
  return want - far
}
const Q = new Quaternion()
/** Turns a bone as if its parents had not turned. */
export function level(bone: Bone, want: Quaternion, ...parents: Bone[]): void {
  Q.identity()
  for (const p of parents) Q.multiply(p.quaternion)
  bone.quaternion.copy(Q.invert()).multiply(want)
}
