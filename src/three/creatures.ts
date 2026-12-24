import { BufferGeometry, Group, Mesh, type Material } from 'three'
import type { Point, Rect } from '../sim/layout'
import { ball, barrel, box, build, cone, oval, type Part, ring, tube, turned } from './models'

type V = [number, number, number]
interface Shape { body: Part[]; leg: Part[]; legs: V[]; head: Part[]; headAt: V; tail: Part[]; tailAt: V; /** Metres to one round of the legs. */ stride: number }

const PONY = '#6e4c31', MANE = '#2a1b12', HOOF = '#1d1611'
const pony: Shape = {
  body: [[oval(0.25, 0.27, 0.58), PONY, [0, 1, 0]], [oval(0.24, 0.27, 0.27), PONY, [0, 1.03, -0.4]], [oval(0.21, 0.26, 0.24), PONY, [0, 1.02, 0.4]], [ring(0.235, 0.04), '#3a2114', [0, 1.06, 0.46], [-0.25, 0, 0]], [box(0.53, 0.05, 0.1), '#3a2114', [0, 1.24, -0.02]]],
  leg: [[tube(0.085, 0.05, 0.4, 9), PONY, [0, -0.18, 0]], [tube(0.045, 0.04, 0.36, 8), '#4b3220', [0, -0.52, 0]], [tube(0.05, 0.065, 0.1, 9), HOOF, [0, -0.73, 0.01]]],
  legs: [[0.13, 0.79, 0.4], [-0.13, 0.79, 0.4], [0.13, 0.79, -0.42], [-0.13, 0.79, -0.42]],
  head: [[tube(0.1, 0.17, 0.56, 10), PONY, [0, 0.2, 0.13], [0.6, 0, 0]], [oval(0.095, 0.115, 0.2), PONY, [0, 0.46, 0.36], [0.5, 0, 0]], [oval(0.07, 0.075, 0.1), '#4a3222', [0, 0.36, 0.52]], ...[-1, 1].flatMap((i): Part[] => [[cone(0.035, 0.12, 6), PONY, [i * 0.06, 0.62, 0.26], [-0.2, 0, -i * 0.2]], [ball(0.016, 6), '#0d0a08', [i * 0.088, 0.49, 0.38]]]), ...[0, 1, 2, 3, 4].map((i): Part => [oval(0.03, 0.1, 0.06, 7), MANE, [0, 0.16 + i * 0.11, -0.03 + i * 0.065], [0.6, 0, 0]]), [box(0.2, 0.025, 0.02), '#3a2114', [0, 0.42, 0.47], [0.5, 0, 0]]],
  headAt: [0, 1.12, 0.5], tail: [[oval(0.05, 0.32, 0.06, 8), MANE, [0, -0.3, -0.04]]], tailAt: [0, 1.14, -0.66], stride: 1.5,
}
const DOG = '#8a6238', PALE = '#cdb48a'
const dog: Shape = {
  body: [[oval(0.1, 0.11, 0.25), DOG, [0, 0.36, 0]], [oval(0.095, 0.12, 0.12), PALE, [0, 0.36, 0.17]]],
  leg: [[tube(0.032, 0.02, 0.28, 7), DOG, [0, -0.13, 0]], [oval(0.026, 0.02, 0.04, 7), PALE, [0, -0.27, 0.015]]],
  legs: [[0.06, 0.29, 0.17], [-0.06, 0.29, 0.17], [0.06, 0.29, -0.17], [-0.06, 0.29, -0.17]],
  head: [[oval(0.075, 0.075, 0.085), DOG, [0, 0.07, 0.05]], [oval(0.035, 0.035, 0.07), PALE, [0, 0.045, 0.14]], [ball(0.016, 6), '#14100c', [0, 0.06, 0.205]], ...[-1, 1].flatMap((i): Part[] => [[oval(0.02, 0.055, 0.035, 7), '#5c3f22', [i * 0.075, 0.075, 0.03], [0, 0, i * 0.3]], [ball(0.01, 6), '#0d0a08', [i * 0.035, 0.095, 0.12]]])],
  headAt: [0, 0.44, 0.22], tail: [[tube(0.012, 0.024, 0.24, 6), DOG, [0, 0.11, -0.05], [-0.4, 0, 0]]], tailAt: [0, 0.42, -0.23], stride: 0.5,
}
const FUR = '#3b3a40', SOCK = '#d8d2c4'
const cat: Shape = {
  body: [[oval(0.058, 0.066, 0.16), FUR, [0, 0.2, 0]], [oval(0.045, 0.05, 0.05), SOCK, [0, 0.195, 0.125]]],
  leg: [[tube(0.02, 0.014, 0.16, 6), FUR, [0, -0.075, 0]], [oval(0.018, 0.014, 0.026, 6), SOCK, [0, -0.155, 0.008]]],
  legs: [[0.034, 0.17, 0.11], [-0.034, 0.17, 0.11], [0.034, 0.17, -0.11], [-0.034, 0.17, -0.11]],
  head: [[oval(0.05, 0.047, 0.047), FUR, [0, 0.05, 0.03]], [oval(0.022, 0.018, 0.02, 7), SOCK, [0, 0.036, 0.07]], ...[-1, 1].flatMap((i): Part[] => [[cone(0.018, 0.04, 4), FUR, [i * 0.028, 0.1, 0.025]], [ball(0.008, 6), '#d8e07a', [i * 0.02, 0.058, 0.071], undefined, 1.4]])],
  headAt: [0, 0.23, 0.15], tail: [[tube(0.009, 0.014, 0.24, 6), FUR, [0, 0.1, -0.04], [-0.35, 0, 0]]], tailAt: [0, 0.23, -0.15], stride: 0.34,
}
const KINDS = { pony, dog, cat }

/** Something on four legs, facing +z. */
export class Beast {
  readonly root = new Group()
  private readonly trunk = new Group()
  private readonly legs: Mesh[]
  private readonly head: Mesh
  private readonly tail: Mesh
  private phase = 0
  private go = 0
  private low = 0
  private clock = 0
  constructor(private readonly kind: keyof typeof KINDS, material: Material) {
    const k = KINDS[kind], mesh = (parts: Part[], [x, y, z]: V) => { const m = new Mesh(build(parts.map(([g, ...rest]): Part => [g.clone(), ...rest])), material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m }
    this.legs = k.legs.map(at => mesh(k.leg, at))
    this.head = mesh(k.head, k.headAt)
    this.tail = mesh(k.tail, k.tailAt)
    this.trunk.add(mesh(k.body, [0, 0, 0]), this.head, this.tail)
    this.root.add(this.trunk, ...this.legs)
  }
  /** `rest` sits a cat or a dog down. `glad` wags, and `look` is how far the head turns. */
  animate(dt: number, speed: number, { rest = false, glad = false, look = 0 }: { rest?: boolean; glad?: boolean; look?: number } = {}): void {
    const k = KINDS[this.kind], small = this.kind !== 'pony', ease = 1 - Math.exp(-dt * 6)
    this.clock += dt
    this.phase = (this.phase + (speed / k.stride) * dt) % 1
    this.go += (Math.min(1, speed * 2) - this.go) * ease
    this.low += (Number(rest) - this.low) * ease
    const wave = Math.PI * 2 * this.phase, sit = small ? this.low : 0, h = k.legs[0][1]
    // Opposite corners step together. Sitting folds the hind legs under and tips the back up.
    this.legs.forEach((m, i) => {
      m.rotation.x = Math.sin(wave + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45 * this.go - (i > 1 ? sit * 1.35 : 0)
      m.position.y = k.legs[i][1] - (i > 1 ? sit * h * 0.82 : 0)
      m.position.z = k.legs[i][2] + (i > 1 ? sit * h * 0.35 : 0)
    })
    this.trunk.rotation.x = -sit * 0.72
    this.trunk.position.set(0, Math.abs(Math.sin(wave)) * 0.02 * this.go * h - sit * h * 0.06, sit * h * 0.8)
    this.head.rotation.set(sit * 0.72 + Math.sin(wave * 2) * 0.05 * this.go + Math.sin(this.clock * 0.8) * 0.05 * (1 - this.go), look + Math.sin(this.clock * 0.43) * 0.25 * (1 - this.go), 0)
    this.tail.rotation.set(sit * 0.5, 0, Math.sin(this.clock * (glad ? 15 : 1.7)) * (glad ? 0.65 : 0.3))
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

const hen = (coat: string): BufferGeometry => build([[oval(0.085, 0.085, 0.13), coat, [0, 0.19, 0]], [cone(0.075, 0.16, 7), coat, [0, 0.27, -0.13], [-0.75, 0, 0]], ...[-1, 1].flatMap((i): Part[] => [[oval(0.02, 0.055, 0.09, 8), '#5d3a22', [i * 0.08, 0.2, -0.01]], [tube(0.008, 0.008, 0.12, 5), '#d08a2a', [i * 0.035, 0.06, 0.01]], [box(0.035, 0.008, 0.06), '#d08a2a', [i * 0.035, 0.005, 0.02]]])])
const henHead = (coat: string): BufferGeometry => build([[tube(0.03, 0.05, 0.13, 8), coat, [0, 0.04, 0.02], [0.2, 0, 0]], [ball(0.036, 9), coat, [0, 0.115, 0.04]], [cone(0.014, 0.045, 5), '#e0a030', [0, 0.11, 0.09], [Math.PI / 2, 0, 0]], [box(0.01, 0.035, 0.05), '#b32d22', [0, 0.16, 0.035]], [oval(0.01, 0.018, 0.01, 6), '#b32d22', [0, 0.08, 0.07]], ...[-1, 1].map((i): Part => [ball(0.006, 5), '#0d0a08', [i * 0.031, 0.122, 0.055]])])
/** Scratches about inside its patch, and scuttles off when someone comes too near. */
export class Hen {
  readonly root = new Group()
  private readonly head: Mesh
  private to: Point
  private rest = 0
  private clock: number
  constructor(private readonly n: number, private readonly patch: Rect, material: Material) {
    const coat = ['#d9cdb4', '#8d5a33', '#b98a4e', '#e4dac6'][n % 4], body = new Mesh(hen(coat), material)
    this.head = new Mesh(henHead(coat), material)
    this.head.position.set(0, 0.24, 0.085)
    body.castShadow = body.receiveShadow = this.head.castShadow = true
    this.root.add(body, this.head)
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
      p.y = Math.abs(Math.sin(this.clock * (this.rest < 0 ? 17 : 8))) * 0.012
      this.head.rotation.x = Math.sin(this.clock * (this.rest < 0 ? 17 : 8)) * 0.16
    } else {
      if (this.rest <= 0) this.rest = 2.5 + ((this.clock * 7.3) % 1) * 4
      this.rest -= dt
      p.y = 0
      // Two quick pecks, then a look round.
      const beat = (this.clock * 0.9) % 2
      this.head.rotation.x = beat < 1.1 ? Math.max(0, Math.sin(beat * 11.4)) * 1.9 : 0
      this.head.rotation.y = beat < 1.1 ? 0 : Math.sin(this.clock * 3) * 0.5
      if (this.rest <= 0) { this.rest = 0; this.to = this.spot() }
    }
    return started
  }
}
export const coop = () => build([
  [box(0.78, 0.5, 0.6), '#6b4728', [0, 0.45, 0]], ...[-1, 1].flatMap((i): Part[] => [[box(0.86, 0.04, 0.46), '#4b301b', [0, 0.82, i * 0.18], [i * 0.62, 0, 0]], [box(0.05, 0.22, 0.05), '#4a3020', [i * 0.34, 0.11, -0.24]], [box(0.05, 0.22, 0.05), '#4a3020', [i * 0.34, 0.11, 0.24]]]),
  [box(0.24, 0.28, 0.03), '#1a110a', [0.14, 0.42, -0.3]], [box(0.22, 0.02, 0.5), '#7a502a', [0.14, 0.14, -0.5], [0.55, 0, 0]], ...[0, 1, 2].map((i): Part => [box(0.22, 0.02, 0.02), '#4a3020', [0.14, 0.07 + i * 0.075, -0.63 + i * 0.12]]), [oval(0.16, 0.05, 0.12, 8), '#b3994f', [-0.2, 0.7, -0.27]],
])
