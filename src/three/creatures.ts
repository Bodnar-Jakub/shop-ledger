import { Bone, type BufferGeometry, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, type Material, Matrix4, MeshStandardMaterial, Object3D, Skeleton, SkinnedMesh, Sphere, Vector3 } from 'three'
import type { Point, Rect } from '../sim/layout'
import JOINTS from './beasts.json'
import { cast, dyed, joined, nodes, SHADE } from './crew'
import { matOf } from './gfx'
import { eye } from './hides'
import { barrel, box, build, detail, oval, type Part, ring, tube, turned } from './models'

type Joints = Record<string, [string | null, number, number, number]>
export type Kind = 'pony' | 'dog' | 'hound' | 'cat'

const STANDS = new Matrix4()
/** Bones as tools/gfx/crew_beasts.py lists them, and the shapes that hang on them. */
class Frame {
  readonly bone: Record<string, Bone> = {}
  readonly rest: Record<string, [number, number, number]> = {}
  private readonly skeleton: Skeleton
  constructor(readonly root: Object3D, joints: Joints, private readonly round: Sphere) {
    for (const [n, [up, x, y, z]] of Object.entries(joints)) {
      const b = (this.bone[n] = new Bone()), at = up ? joints[up] : [null, 0, 0, 0] as const
      this.rest[n] = [x, y, z]
      b.position.set(x - at[1], y - at[2], z - at[3])
      if (up) this.bone[up].add(b); else root.add(b)
    }
    root.updateMatrixWorld(true)
    this.skeleton = new Skeleton(Object.keys(joints).map(n => this.bone[n]))
  }
  wear(g: BufferGeometry, material: Material, shadow = true): SkinnedMesh {
    const m = new SkinnedMesh(g, material)
    m.bind(this.skeleton, STANDS)
    m.boundingSphere = this.round
    m.castShadow = shadow; m.receiveShadow = !shadow
    this.root.add(m)
    return m
  }
}

const coats = new Map<string, { geometry: InstancedBufferGeometry; material: MeshStandardMaterial }>()
/** Hair: the coat drawn again and again, a little further out each time, and only where a hair passes through. One thing to draw. */
function hairs(node: string, layers: number, scale: number): { geometry: InstancedBufferGeometry; material: MeshStandardMaterial } {
  let c = coats.get(node)
  if (c) return c
  const from = nodes('crew-beasts', node).find(p => p.material === 'fur')!.geometry, geometry = new InstancedBufferGeometry(), { metres, mean } = matOf('fur')
  for (const [k, a] of Object.entries(from.attributes)) geometry.setAttribute(k, a)
  geometry.setIndex(from.index)
  geometry.setAttribute('far', new InstancedBufferAttribute(new Float32Array(layers).map((_, i) => (i + 1) / layers), 1))
  geometry.instanceCount = layers
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, color: new Color().setRGB(mean[0], mean[1], mean[2]) })
  material.onBeforeCompile = s => {
    s.uniforms.fine = { value: (metres * scale) / 0.0011 }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float far; attribute vec2 uv1; varying float vFar; varying vec2 vHair; varying float vLong;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFar = far; vHair = uv; vLong = uv1.x * 0.1;
// Hairs lean back and down, more towards their tips.
vec3 lean = vec3(0.0, -0.45, -1.0); lean -= normal * dot(lean, normal);
transformed += (normal * far * 0.62 + lean * far * far * 0.75) * vLong;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float fine; varying float vFar; varying vec2 vHair; varying float vLong;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vLong < 0.0012) discard;
vec2 at = vHair * fine, id = floor(at); float tall = 0.35 + 0.65 * hash(id), r = length(fract(at) - 0.5 - (vec2(hash(id + 7.0), hash(id + 3.0)) - 0.5) * 0.4);
if (vFar > tall || r > 0.52 * (1.0 - vFar / tall) + 0.08) discard;
float deepness = min(1.0, vLong / 0.012);
diffuseColor.rgb *= mix(1.0, mix(0.42, 1.35, vFar), deepness) * mix(1.0, 0.8 + 0.4 * hash(id + 1.0), 0.3 + 0.7 * deepness);`)
  }
  material.customProgramCacheKey = () => 'hairs'
  coats.set(node, (c = { geometry, material }))
  return c
}

interface Gait { /** Metres to one round of the legs. */ stride: number; /** Part of a round that a foot stands. */ stand: number; lift: number; /** When each foot sets down: front left, front right, hind left, hind right. */ beat: [number, number, number, number] }
const WALK: Gait['beat'] = [0.25, 0.75, 0, 0.5], TROT: Gait['beat'] = [0, 0.5, 0.5, 0]
const GAITS: Record<Kind, Gait> = {
  pony: { stride: 1.05, stand: 0.6, lift: 0.1, beat: WALK },
  dog: { stride: 0.46, stand: 0.52, lift: 0.045, beat: TROT },
  hound: { stride: 0.46, stand: 0.52, lift: 0.045, beat: TROT },
  cat: { stride: 0.3, stand: 0.62, lift: 0.022, beat: WALK },
}
const LEGS = ['FL', 'FR', 'HL', 'HR'] as const
const round = (g: number) => new Sphere(new Vector3(0, g, 0), g * 1.9)
const HAIR: Record<Kind, [string, number, number]> = { pony: ['pony/body', 6, 1], dog: ['dog/coat_dog', 16, 0.5], hound: ['dog/coat_hound', 16, 0.5], cat: ['cat/coat_cat', 14, 0.5] }

/** Something on four legs, facing +z. */
export class Beast {
  readonly root = new Group()
  private readonly frame: Frame
  private readonly hair: SkinnedMesh
  private readonly gait: Gait
  private readonly size: number
  private readonly wag: number
  private phase = 0
  private go = 0
  private low = 0
  private glee = 0
  private clock: number
  constructor(private readonly kind: Kind, material: Material) {
    const file = kind === 'hound' ? 'dog' : kind, coat = HAIR[kind], small = kind !== 'pony'
    this.gait = GAITS[kind]
    this.size = kind === 'cat' ? 0.585 : 1
    this.wag = kind === 'cat' ? 0.3 : 1
    this.clock = Object.keys(GAITS).indexOf(kind) * 3.7
    this.frame = new Frame(this.root, JOINTS[file] as unknown as Joints, round(small ? 0.45 : 1))
    this.frame.wear(joined('crew-beasts', small ? [[`${file}/body`, [0, 0, 0]], [coat[0], [0, 0, 0]]] : [[`${file}/body`, [0, 0, 0]]]), material, false)
    this.frame.wear(cast('crew-beasts', small ? [[`${file}/body`, [0, 0, 0]], [coat[0], [0, 0, 0]]] : [[`${file}/body`, [0, 0, 0]]]), SHADE)
    this.frame.wear(nodes('crew-beasts', `${file}/eyes`)[0].geometry, kind === 'cat' ? eye('#b9c23c', { slit: 1, white: '#5a5a30', glow: 0.25 }) : eye(kind === 'pony' ? '#2a1710' : '#5a3216', { white: '#3a2a20' }), false)
    const h = hairs(...coat)
    this.hair = this.frame.wear(h.geometry, h.material, false)
  }
  /** `rest` sits a cat or a dog down. `glad` wags, and `look` is how far the head turns. */
  animate(dt: number, speed: number, { rest = false, glad = false, look = 0 }: { rest?: boolean; glad?: boolean; look?: number } = {}): void {
    const { gait, size, clock } = this, { bone: b, rest: r } = this.frame, small = this.kind !== 'pony', ease = 1 - Math.exp(-dt * 6)
    this.hair.visible = !detail.rough
    this.clock += dt
    this.phase = (this.phase + (speed / gait.stride) * dt) % 1
    this.go += (Math.min(1, speed * 2) - this.go) * ease
    this.low += (Number(rest) - this.low) * ease
    this.glee += (Number(glad) - this.glee) * ease
    const { go, glee } = this, still = 1 - go, wave = Math.PI * 2 * this.phase, sit = small ? this.low : 0, breath = Math.sin(clock * (small ? 2.6 : 1.5))
    // The trunk turns up about the shoulders when it sits, dips once for each foot that lands, and rolls towards the side that carries it.
    const pitch = -sit * 0.72 + Math.sin(wave * 2 + 0.8) * 0.018 * go, bob = Math.cos(wave * 2) * (small ? 0.007 : 0.014) * size * go + breath * 0.0012 * still, pivot: [number, number] = [r.FL1[1], r.FL1[2]], c = Math.cos(pitch), s = Math.sin(pitch)
    const turn = (y: number, z: number): [number, number] => [pivot[0] + (y - pivot[0]) * c - (z - pivot[1]) * s + bob, pivot[1] + (y - pivot[0]) * s + (z - pivot[1]) * c]
    const [ty, tz] = turn(r.trunk[1], r.trunk[2])
    b.trunk.position.set(0, ty, tz)
    b.trunk.rotation.set(pitch, 0, Math.sin(wave) * 0.025 * go)
    b.trunk.scale.x = 1 + breath * 0.012
    LEGS.forEach((leg, i) => {
      const hind = i > 1, j = [0, 1, 2, 3].map(k => r[`${leg}${k}`]), round = (this.phase + gait.beat[i]) % 1, stands = round < gait.stand, air = (round - gait.stand) / (1 - gait.stand), reach = gait.stride * gait.stand * 0.5
      const along = (stands ? 1 - (2 * round) / gait.stand : -Math.cos(air * Math.PI)) * reach * go, up = stands ? 0 : Math.sin(air * Math.PI) * gait.lift * go
      // How far a bone of the leg swings from the way it was made, as seen from outside. Forward is less than nothing.
      const swing = -(along / (j[0][1] || 1)) * (hind ? 0.75 : 0.55), [ay, az] = turn(j[0][1], j[0][2]), lay = (p: number[], q: number[], a: number): [number, number] => { const y = q[1] - p[1], z = q[2] - p[2]; return [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)] }
      const first = lay(j[0], j[1], swing), ky = ay + first[0], kz = az + first[1], fy = j[3][1] + up, fz = j[3][2] + along
      const l1 = Math.hypot(j[2][1] - j[1][1], j[2][2] - j[1][2]), l2 = Math.hypot(j[3][1] - j[2][1], j[3][2] - j[2][2]), dy = fy - ky, dz = fz - kz, d = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, Math.hypot(dy, dz)))
      const way = Math.atan2(dz, -dy), bend = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) * (hind ? -1 : 1), at1 = way + bend, my = -Math.cos(at1) * l1, mz = Math.sin(at1) * l1, ty2 = -Math.cos(way) * d - my, tz2 = Math.sin(way) * d - mz, at2 = Math.atan2(tz2, -ty2)
      const was = (p: number[], q: number[]) => Math.atan2(q[2] - p[2], -(q[1] - p[1])), a = [swing, was(j[1], j[2]) - at1, was(j[2], j[3]) - at2, stands ? (round > gait.stand * 0.8 ? (round / gait.stand - 0.8) * 1.6 * go : 0) : Math.sin(Math.min(1, air * 1.35) * Math.PI) * 0.8 * go]
      // Sitting folds the hind legs: thigh forward, shin back, the foot flat.
      if (hind && sit > 0.001) [was(j[0], j[1]) - 1.45, was(j[1], j[2]) + 0.95, was(j[2], j[3]) - 1.42, 0].forEach((v, k) => { a[k] += (v - a[k]) * sit })
      a.forEach((v, k) => { b[`${leg}${k}`].rotation.x = v - (k ? a[k - 1] : pitch) })
    })
    const nod = Math.sin(wave * 2 + 0.6) * (small ? 0.03 : 0.07) * go, idle = Math.sin(clock * 0.43) * 0.22 * still, sniff = small ? 0 : Math.max(0, Math.sin(clock * 0.21)) ** 3 * 0.35 * still, turnTo = look + idle * (look ? 0.3 : 1)
    b.neck.rotation.set(sit * 0.3 + nod + sniff - (small ? 0.12 * glee : 0), turnTo * 0.4, 0)
    if (b.neck2) b.neck2.rotation.set(nod * 0.5 + sniff * 0.6, turnTo * 0.25, 0)
    b.head.rotation.set(sit * 0.42 - nod * 0.8 + Math.sin(clock * 0.8) * 0.04 * still, turnTo * (b.neck2 ? 0.35 : 0.6), Math.max(0, Math.sin(clock * 0.31)) ** 6 * 0.3 * still * (small ? 1 : 0.2))
    b.jaw.rotation.x = small && this.wag === 1 ? 0.06 + glee * (0.22 + 0.06 * Math.sin(clock * 13)) + go * 0.12 : 0.02 + Math.max(0, Math.sin(clock * 0.37)) ** 9 * Math.abs(Math.sin(clock * 5)) * 0.1
    for (const [n, i] of [['earL', 1], ['earR', -1]] as const) { const flick = Math.max(0, Math.sin(clock * 0.9 + i * 1.9)) ** 24 * 0.5; b[n].rotation.set(nod * 1.5 + flick * 0.5, i * flick, i * (small && this.wag === 1 ? Math.sin(wave * 2) * 0.1 * go : flick * 0.4)) }
    // The tail follows itself, each part a little later.
    for (const [n, k] of [['tail1', 0], ['tail2', 1], ['tail3', 2]] as const) {
      const slow = Math.sin(clock * 1.7 - k * 0.9) * 0.16 * (k * 0.5 + 0.5), quick = Math.sin(clock * 15 - k * 0.7) * 0.42 * this.wag
      b[n].rotation.set(k ? -sit * 0.15 : -go * 0.1, (slow * (small ? 1 : 0.4) + go * Math.sin(wave - k) * 0.08) * (1 - glee) + quick * glee, slow * 0.3)
    }
  }
}

/** A full sack, tied at the neck. */
export const SACK: [number, number][] = [[0.001, 0], [0.16, 0.01], [0.19, 0.08], [0.18, 0.24], [0.12, 0.36], [0.045, 0.42], [0.085, 0.49], [0.001, 0.5]]
/** Pulled behind the pony, facing +z, its wheels apart so that they can turn. */
export const cartBody = () => build([
  [box(0.86, 0.07, 1.5), '#6b4728', [0, 0.66, 0]], ...[-1, 1].flatMap((i): Part[] => [[box(0.05, 0.3, 1.5), '#7d532c', [i * 0.42, 0.84, 0]], [box(0.05, 0.05, 2.1), '#543519', [i * 0.33, 0.86, 1.6]]]),
  ...[-0.74, 0.74].map((z): Part => [box(0.86, 0.3, 0.05), '#7a502a', [0, 0.84, z]]), [tube(0.035, 0.035, 0.98, 8), '#2b2420', [0, 0.46, 0], [0, 0, Math.PI / 2]],
  [barrel(), '#ffffff', [-0.12, 0.7, -0.4]], ...[[0.16, 0.2], [-0.2, 0.25], [0.02, 0.5]].map(([x, z], i): Part => [turned(SACK, 12), ['#7d6a48', '#6f5d3f', '#86724e'][i], [x, 0.68, z], [0, i, 0.1]]),
  [box(0.12, 0.17, 0.12), '#ffb347', [0.36, 1.2, 0.7]], [box(0.15, 0.03, 0.15), '#2b2420', [0.36, 1.3, 0.7]], [box(0.03, 0.4, 0.03), '#2b2420', [0.44, 1.12, 0.7]],
])
export const wheel = () => build([[ring(0.42, 0.035), '#4a3020', [0, 0, 0], [0, Math.PI / 2, 0]], [tube(0.07, 0.07, 0.1, 10), '#7d858b', [0, 0, 0], [0, 0, Math.PI / 2]], ...[0, 1, 2, 3].map((i): Part => [box(0.03, 0.82, 0.04), '#6b4728', [0, 0, 0], [(i * Math.PI) / 4, 0, 0]])])
export const lute = () => build([[oval(0.13, 0.16, 0.075, 14), '#9a5f2c', [0, 0, 0]], [tube(0.125, 0.125, 0.012, 16), '#d0a266', [0, 0, 0.055], [Math.PI / 2, 0, 0]], [tube(0.032, 0.032, 0.014, 12), '#2a1a10', [0, 0.01, 0.058], [Math.PI / 2, 0, 0]], [box(0.035, 0.42, 0.025), '#4a2c18', [0, 0.33, 0.045]], [box(0.05, 0.12, 0.03), '#3a2114', [0, 0.57, 0.02], [-0.5, 0, 0]], ...[-1, 0, 1].map((i): Part => [box(0.002, 0.55, 0.002), '#e8dcc0', [i * 0.009, 0.24, 0.066]])])

const HENS = [['#d9cdb4', '#e4dac6'], ['#8d5a33', '#6f4526'], ['#b98a4e', '#96703c'], ['#e4dac6', '#cfc3ab']]
/** Scratches about inside its patch, and scuttles off when someone comes too near. */
export class Hen {
  readonly root = new Group()
  private readonly frame: Frame
  private to: Point
  private rest = 0
  private clock: number
  private step = 0
  private down = 0
  private fright = 0
  constructor(private readonly n: number, private readonly patch: Rect, _material?: Material) {
    const [coat, back] = HENS[n % 4]
    this.frame = new Frame(this.root, JOINTS.hen as unknown as Joints, round(0.3))
    this.frame.wear(joined('crew-beasts', [['hen/body', [0, 0, 0]]]), dyed(coat, back, back), false)
    this.frame.wear(cast('crew-beasts', [['hen/body', [0, 0, 0]]]), SHADE)
    this.frame.wear(nodes('crew-beasts', 'hen/eyes')[0].geometry, eye('#c8741c', { white: '#8a3a20' }), false)
    this.clock = n * 1.7
    this.to = this.spot()
    this.root.position.set(this.to[0], 0, this.to[1])
  }
  private spot(): Point { const { x0, x1, z0, z1 } = this.patch, r = (k: number) => { const v = Math.sin((this.clock + this.n) * k) * 43758.5; return v - Math.floor(v) }; return [x0 + r(12.9) * (x1 - x0), z0 + r(78.2) * (z1 - z0)] }
  /** Returns whether it has just been frightened. */
  update(dt: number, near: Point[]): boolean {
    this.clock += dt
    const p = this.root.position, foe = near.find(([x, z]) => Math.hypot(x - p.x, z - p.z) < 1.1), { x0, x1, z0, z1 } = this.patch
    let started = false
    if (foe && dt) {
      const d = Math.max(0.01, Math.hypot(p.x - foe[0], p.z - foe[1])), away: Point = [Math.min(x1, Math.max(x0, p.x + ((p.x - foe[0]) / d) * 1.6)), Math.min(z1, Math.max(z0, p.z + ((p.z - foe[1]) / d) * 1.6))]
      // Cornered, it slips past to the other side.
      this.to = Math.hypot(away[0] - p.x, away[1] - p.z) > 0.4 ? away : [x0 + x1 - p.x, z0 + z1 - p.z]
      started = this.rest >= 0
      this.rest = -1
    }
    const dx = this.to[0] - p.x, dz = this.to[1] - p.z, far = Math.hypot(dx, dz), speed = this.rest < 0 ? 2.1 : 0.45
    if (far > 0.08 && this.rest <= 0) {
      const step = Math.min(far, speed * dt)
      p.x += (dx / far) * step; p.z += (dz / far) * step
      let turn = Math.atan2(dx, dz) - this.root.rotation.y
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      this.root.rotation.y += turn * Math.min(1, dt * 9)
      this.pose(dt, step, this.rest < 0)
    } else {
      if (this.rest <= 0) this.rest = 2.5 + ((this.clock * 7.3) % 1) * 4
      this.rest -= dt
      this.pose(dt, 0, false)
      if (this.rest <= 0) { this.rest = 0; this.to = this.spot() }
    }
    return started
  }
  /** `step` is how far it has just walked. */
  private pose(dt: number, step: number, fright: boolean): void {
    const { bone: b, rest: r } = this.frame, ease = 1 - Math.exp(-dt * 9), going = step > 0, t = this.clock
    this.step = (this.step + step / (fright ? 0.26 : 0.17)) % 1
    this.fright += (Number(fright) - this.fright) * ease
    // Two quick pecks, then a look round.
    const beat = (t * 0.9) % 2, peck = going || beat >= 1.1 ? 0 : 0.55 + 0.45 * Math.max(0, Math.sin(beat * 11.4))
    this.down += (peck - this.down) * (1 - Math.exp(-dt * 22))
    const { down, fright: f } = this, wave = Math.PI * 2 * this.step, half = (this.step * 2) % 1
    this.root.position.y = 0
    // The head stays where it is while the body walks on under it, then darts ahead.
    const thrust = going ? (half < 0.72 ? 0.5 - half / 0.72 : (half - 0.72) / 0.28 - 0.5) : 0
    b.trunk.position.set(0, r.trunk[1] - down * 0.018 + (going ? Math.abs(Math.sin(wave)) * 0.007 : 0), r.trunk[2])
    b.trunk.rotation.set(down * 0.62 - f * 0.12, going ? Math.sin(wave) * 0.07 : 0, going ? Math.sin(wave) * 0.05 : 0)
    b.neck.rotation.set(down * 0.75 + thrust * 0.42 + f * 0.35, 0, 0)
    b.neck2.rotation.set(down * 0.55 + thrust * 0.2 - f * 0.2, going || down > 0.1 ? 0 : Math.sin(t * 3) * 0.35, 0)
    b.head.rotation.set(-down * 0.25 - thrust * 0.62 - f * 0.15 + down * down * 0.35, going || down > 0.1 ? 0 : Math.sign(Math.sin(t * 3)) * 0.35, 0)
    b.tail1.rotation.set(-down * 0.2 + (going ? Math.sin(wave * 2) * 0.05 : 0) + f * 0.25, 0, 0)
    const flap = f * (0.7 + 0.5 * Math.sin(t * 38)) + Math.max(0, Math.sin(t * 0.37 + this.n)) ** 40 * 0.5
    b.wingL.rotation.z = flap; b.wingR.rotation.z = -flap
    for (const [leg, off] of [['HL', 0], ['HR', 0.5]] as const) {
      const q = (this.step + off) % 1, air = q > 0.55 ? Math.sin(((q - 0.55) / 0.45) * Math.PI) : 0, a = going ? (q < 0.55 ? -0.5 + (q / 0.55) : 0.5 - (q - 0.55) / 0.45) * (0.9 + f * 0.3) : 0, up = b.trunk.rotation.x
      b[`${leg}1`].rotation.x = a * 0.7 - air * 0.5 - up; b[`${leg}2`].rotation.x = a * 0.3 + air * 1.0; b[`${leg}3`].rotation.x = -a - air * 0.1
    }
  }
}
export const coop = () => build([
  [box(0.78, 0.5, 0.6), '#6b4728', [0, 0.45, 0]], ...[-1, 1].flatMap((i): Part[] => [[box(0.86, 0.04, 0.46), '#4b301b', [0, 0.82, i * 0.18], [i * 0.62, 0, 0]], [box(0.05, 0.22, 0.05), '#4a3020', [i * 0.34, 0.11, -0.24]], [box(0.05, 0.22, 0.05), '#4a3020', [i * 0.34, 0.11, 0.24]]]),
  [box(0.24, 0.28, 0.03), '#1a110a', [0.14, 0.42, -0.3]], [box(0.22, 0.02, 0.5), '#7a502a', [0.14, 0.14, -0.5], [0.55, 0, 0]], ...[0, 1, 2].map((i): Part => [box(0.22, 0.02, 0.02), '#4a3020', [0.14, 0.07 + i * 0.075, -0.63 + i * 0.12]]), [oval(0.16, 0.05, 0.12, 8), '#b3994f', [-0.2, 0.7, -0.27]],
])
