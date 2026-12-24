import { Group, Mesh, MeshStandardMaterial, Sprite } from 'three'
import { ball, box, build, cone, type Part, rock, tube } from './models'

const SKIN = ['#e6b48c', '#c98d62', '#8d5a3a', '#f0c9a4', '#a9714b', '#7ea06a']
const CLOTH = ['#5b3a4f', '#3d5461', '#6b4a2c', '#47583a', '#73413a', '#3f3f5c', '#7a6a3f', '#54505a']
const HAIR = ['#2e2018', '#6b4423', '#b5803f', '#8f8b86', '#7c2f1d']
const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
const mesh = (parts: Part[]) => { const m = new Mesh(build(parts), material); m.castShadow = true; m.receiveShadow = true; return m }

/** A chunky figure facing +z, about 1.75 metres tall. */
export class Person {
  readonly root = new Group()
  private readonly body = new Group()
  private readonly legs: Mesh[] = []
  private readonly arms: Mesh[] = []
  private stride = 0
  private pace = 0
  private hold = 0

  private readonly work: number
  /** How tall they stand, for what floats above them. */
  readonly height: number

  constructor(look: number, kind: 'customer' | 'keeper' | 'goblin' | 'golem' | 'hero' = 'customer') {
    const keeper = kind === 'keeper', hero = kind === 'hero'
    this.work = look
    this.height = kind === 'goblin' ? 1.4 : kind === 'golem' ? 2.35 : 2.15
    if (kind === 'goblin') { this.goblin(look); return }
    if (kind === 'golem') { this.golem(look); return }
    const at = (list: string[], n: number) => list[Math.floor(look / n) % list.length]
    const skin = keeper ? '#dca57c' : at(SKIN, 1), cloth = keeper ? '#7a2f2a' : at(CLOTH, 7), hair = keeper ? '#4a2c18' : at(HAIR, 61), extra = Math.floor(look / 311) % 5
    const torso: Part[] = [
      [tube(0.2, 0.27, 0.62, 10), cloth, [0, 1.02, 0]], [ball(0.21, 10), cloth, [0, 1.3, 0]], [tube(0.275, 0.275, 0.07, 10), '#33241a', [0, 0.82, 0]],
      [ball(0.17, 12), skin, [0, 1.58, 0]], [box(0.05, 0.05, 0.06), skin, [0, 1.56, 0.17]],
      [ball(0.024, 6), '#17110d', [-0.06, 1.61, 0.152]], [ball(0.024, 6), '#17110d', [0.06, 1.61, 0.152]],
    ]
    if (keeper) torso.push([box(0.34, 0.62, 0.03), '#d9cba6', [0, 0.92, 0.255], [-0.09, 0, 0]], [ball(0.182, 12), hair, [0, 1.65, -0.035]], [ball(0.12, 8), hair, [0, 1.47, 0.1]])
    else if (hero) {
      const cape = ['#7d2b2b', '#2c4a6e', '#3f6140'][look % 3], steel = '#9aa4ab'
      torso.push([tube(0.23, 0.29, 0.42, 10), steel, [0, 1.13, 0]], [ball(0.19, 12), steel, [0, 1.66, -0.02]], [box(0.05, 0.16, 0.36), cape, [0, 1.86, -0.03]], [box(0.42, 0.95, 0.04), cape, [0, 0.95, -0.27], [0.1, 0, 0]],
        ...[-1, 1].map((i): Part => [ball(0.13, 9), steel, [i * 0.28, 1.36, 0]]), [box(0.06, 0.95, 0.03), '#c9d2d8', [0.05, 1.2, -0.34], [0, 0, 0.6]], [box(0.26, 0.05, 0.05), '#d9a441', [-0.16, 1.5, -0.34], [0, 0, 0.6]], [tube(0.02, 0.02, 0.2, 6), '#4a3020', [-0.22, 1.6, -0.34], [0, 0, 0.6]])
    } else if (extra === 0) torso.push([cone(0.24, 0.42, 10), cloth, [0, 1.8, -0.04], [-0.12, 0, 0]], [tube(0.23, 0.25, 0.1, 10), cloth, [0, 1.42, 0]])
    else if (extra === 1) torso.push([tube(0.3, 0.3, 0.025, 14), '#3a2a1c', [0, 1.7, 0]], [cone(0.17, 0.3, 10), '#3a2a1c', [0, 1.85, 0]])
    else torso.push([ball(0.182, 12), hair, [0, 1.65, -0.035]])
    if (!keeper && !hero && extra === 3) torso.push([ball(0.11, 8), hair, [0, 1.46, 0.1]])
    if (!keeper && !hero && extra === 4) torso.push([box(0.3, 0.36, 0.16), '#6e5231', [0, 1.12, -0.28]])
    this.body.add(mesh(torso))
    for (const i of [-1, 1]) {
      const leg = mesh([[tube(0.085, 0.075, 0.62, 8), '#3a2f28', [0, -0.31, 0]], [box(0.15, 0.1, 0.26), '#241a13', [0, -0.67, 0.04]]])
      leg.position.set(i * 0.11, 0.72, 0)
      const arm = mesh([[ball(0.085, 8), cloth, [0, -0.01, 0]], [tube(0.07, 0.055, 0.5, 8), cloth, [0, -0.24, 0]], [ball(0.065, 8), skin, [0, -0.52, 0]]])
      arm.position.set(i * 0.27, 1.33, 0)
      arm.rotation.z = i * 0.12
      this.legs.push(leg)
      this.arms.push(arm)
      this.body.add(leg, arm)
    }
    this.root.add(this.body)
    const size = keeper ? 1 : 0.93 + (look % 17) / 120
    this.body.scale.setScalar(size)
  }

  private limbs(leg: Part[], arm: Part[][], hip: [number, number], shoulder: [number, number]): void {
    for (const i of [0, 1]) {
      const side = i ? 1 : -1, l = mesh(leg.map(([g, ...rest]): Part => [g.clone(), ...rest])), a = mesh(arm[i])
      l.position.set(side * hip[0], hip[1], 0)
      a.position.set(side * shoulder[0], shoulder[1], 0)
      this.legs.push(l)
      this.arms.push(a)
      this.body.add(l, a)
    }
    this.root.add(this.body)
  }
  private goblin(look: number): void {
    const skin = ['#6f9a4a', '#7fa653', '#5d8a56', '#8a9a48'][look % 4], cloth = ['#6b4a2c', '#5b3a4f', '#3d5461', '#73413a', '#6a6236'][Math.floor(look / 5) % 5]
    this.body.add(mesh([
      [tube(0.15, 0.21, 0.38, 9), cloth, [0, 0.56, 0]], [tube(0.215, 0.215, 0.05, 9), '#33241a', [0, 0.46, 0]], [ball(0.19, 11), skin, [0, 0.92, 0.02]],
      [cone(0.045, 0.17, 7), skin, [0, 0.9, 0.24], [1.7, 0, 0]],
      ...[-1, 1].flatMap((i): Part[] => [[cone(0.07, 0.3, 5), skin, [i * 0.27, 0.97, -0.02], [0, 0, i * -1.25]], [ball(0.038, 7), '#ffe07a', [i * 0.075, 0.97, 0.165]], [ball(0.017, 6), '#17110d', [i * 0.075, 0.97, 0.198]]]),
      ...(look % 3 ? [[cone(0.17, 0.26, 8), cloth, [0, 1.13, -0.02], [-0.15, 0, 0]] as Part] : []),
    ]))
    const arm = (): Part[] => [[tube(0.045, 0.035, 0.34, 7), skin, [0, -0.16, 0]], [ball(0.05, 7), skin, [0, -0.35, 0]]]
    this.limbs([[tube(0.055, 0.045, 0.32, 7), skin, [0, -0.16, 0]], [box(0.11, 0.06, 0.2), '#4a3020', [0, -0.35, 0.04]]], [arm(), arm()], [0.09, 0.38], [0.2, 0.7])
  }
  private golem(look: number): void {
    const stone = ['#75716a', '#6d6f76', '#7b6c5b'][look % 3], dark = '#4d4a47', ember = '#ffb347'
    this.body.add(mesh([
      [box(0.78, 0.7, 0.5), stone, [0, 1.3, 0]], [box(0.6, 0.3, 0.42), dark, [0, 0.86, 0]], [box(0.42, 0.34, 0.38), stone, [0, 1.84, 0.04]], [box(0.46, 0.08, 0.42), dark, [0, 1.98, 0.03]],
      [box(0.07, 0.05, 0.02), ember, [-0.1, 1.86, 0.235]], [box(0.07, 0.05, 0.02), ember, [0.1, 1.86, 0.235]], [rock(0.12), ember, [0, 1.36, 0.23]], [rock(0.17), dark, [-0.36, 1.62, -0.05]], [rock(0.2), dark, [0.37, 1.62, 0]],
      [tube(0.07, 0.09, 0.4, 7), dark, [0.22, 1.85, -0.25]],
    ]))
    const arm = (): Part[] => [[box(0.22, 0.4, 0.24), stone, [0, -0.2, 0]], [box(0.26, 0.42, 0.28), dark, [0, -0.6, 0]]]
    this.limbs([[box(0.24, 0.62, 0.28), stone, [0, -0.3, 0]], [box(0.3, 0.12, 0.4), dark, [0, -0.64, 0.04]]], [arm(), arm()], [0.19, 0.7], [0.52, 1.56])
  }

  /** speed in metres per second of real time. */
  animate(dt: number, speed: number, carrying: boolean, working = false, limp = false): void {
    this.pace += (Math.min(1, speed / 2.2) - this.pace) * Math.min(1, dt * 10)
    this.hold += ((carrying ? 1 : 0) - this.hold) * Math.min(1, dt * 12)
    this.stride += dt * Math.min(speed, 8) * 3.1
    const swing = Math.sin(this.stride) * 0.75 * this.pace
    this.legs.forEach((l, i) => { l.rotation.x = i ? swing : -swing })
    this.arms.forEach((a, i) => { a.rotation.x = (i ? -swing : swing) * 0.8 * (1 - this.hold) - 1.25 * this.hold })
    if (working) this.arms[1].rotation.x = -1.3 + Math.sin(performance.now() * 0.011 + this.work) * 0.75
    // A bad leg: one hip drops with every other step, and they lean on it standing still.
    this.body.rotation.z = limp ? 0.07 + Math.max(0, Math.sin(this.stride)) * 0.16 * this.pace : 0
    if (limp) this.legs[0].rotation.x *= 0.35
    this.body.position.y = Math.abs(Math.cos(this.stride)) * 0.045 * this.pace
  }
  turn(dx: number, dz: number, dt: number): void {
    if (!dx && !dz) return
    let d = Math.atan2(dx, dz) - this.root.rotation.y
    d = Math.atan2(Math.sin(d), Math.cos(d))
    this.root.rotation.y += d * Math.min(1, dt * 11)
  }
  dispose(): void { this.root.removeFromParent(); this.root.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); else if (o instanceof Sprite) o.material.dispose() }) }
}
