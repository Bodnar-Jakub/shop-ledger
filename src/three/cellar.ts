import { AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Points, PointsMaterial } from 'three'
import type { Outcome } from '../sim/cellar'
import { HATCH, type Point } from '../sim/layout'
import { Deep } from './deep'
import { box, build, hatch, type Part } from './models'
import { glow } from './textures'

const MID: Point = [(HATCH.x0 + HATCH.x1) / 2, (HATCH.z0 + HATCH.z1) / 2]
const WIDE = HATCH.x1 - HATCH.x0, DEEP = HATCH.z1 - HATCH.z0
const SPARKS = 48
/** How many sparks fly out, and their colour. */
const SHOW: Record<Outcome, [number, string]> = { nothing: [0, '#000'], coins: [10, '#ffc861'], item: [6, '#cfd8c8'], rare: [18, '#7fd0ff'], blessing: [22, '#9dffb0'], curse: [22, '#c04cff'], jackpot: [SPARKS, '#ffd257'] }

/** The pit under the storeroom floor. Whatever lives there never shows more than its eyes, and some wet dark round them. */
export class CellarView {
  readonly root = new Group()
  private readonly lid: Mesh
  private readonly deep = new Deep()
  private readonly light = new PointLight('#ffa92e', 0, 3.2, 1.6)
  private readonly sparks: Points
  private readonly speeds = new Float32Array(SPARKS * 3)
  /** True on the frame it starts to rattle the lid. */
  scratching = false
  private stirring = false
  private angle = 0
  private since = 99
  private outcome: Outcome = 'nothing'

  constructor(solid: MeshStandardMaterial) {
    this.root.position.set(MID[0], 0, MID[1])
    const pit = new Mesh(new BoxGeometry(WIDE, 2.4, DEEP), new MeshStandardMaterial({ color: '#1a1512', roughness: 1, side: BackSide }))
    pit.position.y = -1.21
    const floor = new Mesh(new PlaneGeometry(WIDE, DEEP).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#000' }))
    floor.position.y = -1.9
    const rim: Part[] = [-1, 1].flatMap((i): Part[] => [[box(WIDE + 0.24, 0.05, 0.12), '#33241a', [0, 0.02, i * (DEEP / 2 + 0.05)]], [box(0.12, 0.05, DEEP), '#33241a', [i * (WIDE / 2 + 0.05), 0.02, 0]]])
    const edge = new Mesh(build(rim), solid)
    this.lid = new Mesh(hatch().translate(0, 0.02, DEEP / 2), solid)
    this.lid.position.z = -DEEP / 2
    this.lid.castShadow = edge.receiveShadow = true
    this.light.position.set(0.1, -0.1, 0.42)
    this.root.add(pit, floor, edge, this.lid, this.light)
    this.root.add(this.deep.root)
    this.sparks = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(SPARKS * 3).fill(-9), 3)), new PointsMaterial({ map: glow(), size: 0.11, transparent: true, depthWrite: false, blending: AdditiveBlending }))
    this.sparks.frustumCulled = false
    this.sparks.visible = false
    this.root.add(this.sparks)
  }

  /** Plays what it gave, once the lid has bounced. */
  react(outcome: Outcome): void { this.since = 0; this.outcome = outcome }

  update(dt: number, t: number, day: number, full: boolean, [px, pz]: Point): void {
    const awake = day >= 3, dx = px - MID[0], dz = pz - MID[1], near = Math.hypot(dx, dz) < 2.4
    const before = this.since
    this.since += dt
    // It snaps shut while it chews.
    const chewing = this.since < 0.9
    const want = awake && near && !chewing ? 1.8 : 0
    this.angle += (want - this.angle) * Math.min(1, dt * (chewing ? 16 : 5))
    const rattle = !awake && day < 2 ? 0 : chewing ? Math.abs(Math.sin(this.since * 28)) * 0.09 : !near && Math.sin(t * 0.7) > 0.93 ? Math.abs(Math.sin(t * 31)) * 0.05 : 0
    const stirring = rattle > 0 && !chewing
    this.scratching = stirring && !this.stirring
    this.stirring = stirring || (this.stirring && Math.sin(t * 0.7) > 0.93)
    this.lid.rotation.x = -(this.angle + rattle)
    if (before < 0.9 && this.since >= 0.9) this.burst()
    const mad = this.outcome === 'curse' && this.since < 6, glad = (this.outcome === 'jackpot' || this.outcome === 'blessing') && this.since < 6
    this.deep.root.visible = this.angle + rattle > 0.01
    if (this.deep.root.visible) this.deep.update(dt, t, dx, dz, { mad, glad, full, near })
    this.light.intensity = Math.min(1, this.angle) * (mad ? 2.4 : 1.3)
    this.fly(dt)
  }

  private burst(): void {
    const [n, color] = SHOW[this.outcome], at = this.sparks.geometry.getAttribute('position') as BufferAttribute
    ;(this.sparks.material as PointsMaterial).color.set(color)
    this.sparks.visible = n > 0
    for (let i = 0; i < SPARKS; i++) {
      at.setXYZ(i, 0, i < n ? 0.05 : -99, 0)
      const a = Math.random() * 6.3, v = 0.3 + Math.random() * 1.1
      this.speeds.set([Math.cos(a) * v, i < n ? 2.2 + Math.random() * 2 : 0, Math.sin(a) * v + 0.3], i * 3)
    }
    at.needsUpdate = true
  }
  private fly(dt: number): void {
    if (!this.sparks.visible) return
    if (this.since > 3) { this.sparks.visible = false; return }
    const at = this.sparks.geometry.getAttribute('position') as BufferAttribute, light = this.outcome === 'blessing' || this.outcome === 'curse'
    for (let i = 0; i < SPARKS; i++) {
      if (at.getY(i) < -9) continue
      this.speeds[i * 3 + 1] -= dt * (light ? 1.5 : 7)
      const y = at.getY(i) + this.speeds[i * 3 + 1] * dt
      at.setXYZ(i, at.getX(i) + this.speeds[i * 3] * dt, Math.max(0.03, y), at.getZ(i) + this.speeds[i * 3 + 2] * dt)
      if (y < 0.03) this.speeds.fill(0, i * 3, i * 3 + 3)
    }
    at.needsUpdate = true
  }
}
