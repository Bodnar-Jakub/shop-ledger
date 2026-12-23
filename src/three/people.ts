import { Group, Mesh, MeshStandardMaterial } from 'three'
import { ball, box, build, cone, type Part, tube } from './models'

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

  constructor(look: number, keeper = false) {
    const at = (list: string[], n: number) => list[Math.floor(look / n) % list.length]
    const skin = keeper ? '#dca57c' : at(SKIN, 1), cloth = keeper ? '#7a2f2a' : at(CLOTH, 7), hair = keeper ? '#4a2c18' : at(HAIR, 61), extra = Math.floor(look / 311) % 5
    const torso: Part[] = [
      [tube(0.2, 0.27, 0.62, 10), cloth, [0, 1.02, 0]], [ball(0.21, 10), cloth, [0, 1.3, 0]], [tube(0.275, 0.275, 0.07, 10), '#33241a', [0, 0.82, 0]],
      [ball(0.17, 12), skin, [0, 1.58, 0]], [box(0.05, 0.05, 0.06), skin, [0, 1.56, 0.17]],
      [ball(0.024, 6), '#17110d', [-0.06, 1.61, 0.152]], [ball(0.024, 6), '#17110d', [0.06, 1.61, 0.152]],
    ]
    if (keeper) torso.push([box(0.34, 0.62, 0.03), '#d9cba6', [0, 0.92, 0.255], [-0.09, 0, 0]], [ball(0.182, 12), hair, [0, 1.65, -0.035]], [ball(0.12, 8), hair, [0, 1.47, 0.1]])
    else if (extra === 0) torso.push([cone(0.24, 0.42, 10), cloth, [0, 1.8, -0.04], [-0.12, 0, 0]], [tube(0.23, 0.25, 0.1, 10), cloth, [0, 1.42, 0]])
    else if (extra === 1) torso.push([tube(0.3, 0.3, 0.025, 14), '#3a2a1c', [0, 1.7, 0]], [cone(0.17, 0.3, 10), '#3a2a1c', [0, 1.85, 0]])
    else torso.push([ball(0.182, 12), hair, [0, 1.65, -0.035]])
    if (!keeper && extra === 3) torso.push([ball(0.11, 8), hair, [0, 1.46, 0.1]])
    if (!keeper && extra === 4) torso.push([box(0.3, 0.36, 0.16), '#6e5231', [0, 1.12, -0.28]])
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

  /** speed in metres per second of real time. */
  animate(dt: number, speed: number, carrying: boolean): void {
    this.pace += (Math.min(1, speed / 2.2) - this.pace) * Math.min(1, dt * 10)
    this.hold += ((carrying ? 1 : 0) - this.hold) * Math.min(1, dt * 12)
    this.stride += dt * Math.min(speed, 8) * 3.1
    const swing = Math.sin(this.stride) * 0.75 * this.pace
    this.legs.forEach((l, i) => { l.rotation.x = i ? swing : -swing })
    this.arms.forEach((a, i) => { a.rotation.x = (i ? -swing : swing) * 0.8 * (1 - this.hold) - 1.25 * this.hold })
    this.body.position.y = Math.abs(Math.cos(this.stride)) * 0.045 * this.pace
  }
  turn(dx: number, dz: number, dt: number): void {
    if (!dx && !dz) return
    let d = Math.atan2(dx, dz) - this.root.rotation.y
    d = Math.atan2(Math.sin(d), Math.cos(d))
    this.root.rotation.y += d * Math.min(1, dt * 11)
  }
  dispose(): void { this.root.removeFromParent(); this.root.traverse(o => { if (o instanceof Mesh) o.geometry.dispose() }) }
}
