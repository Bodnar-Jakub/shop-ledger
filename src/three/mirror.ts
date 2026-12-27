import { type Mesh, type Object3D, PMREMGenerator, Points, type Scene, Sprite, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import type { Room } from './lamps'

/** Where each room is seen from for what metal, glass and varnish in it mirror. */
const FROM: Record<Room, [number, number, number]> = { shop: [1.2, 1.6, 3], store: [-2.4, 1.6, -5.9], work: [-8.8, 1.6, -6.2], yard: [5, 1.7, -6.6], street: [-1, 1.8, 9.2], market: [18, 1.8, 8.8] }

/** Takes a small picture all round of every room, a moment after you first walk in. */
export class Mirrors {
  private readonly taken = new Map<Room, { target: WebGLRenderTarget; key: string }>()
  private room: Room | '' = ''
  private stay = 0
  constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene) {}

  /** `key` says what the light depends on: when it changes, rooms are looked at again. */
  update(room: Room, key: string, dt: number, moving: Iterable<Mesh>): void {
    this.stay = room === this.room ? this.stay + dt : this.room ? 0 : 1
    this.room = room
    const old = this.taken.get(room)
    if (old && old.key === key) { this.scene.environment = old.target.texture; return }
    // Lamps first have to come up.
    if (this.stay < 0.5) return
    const hidden: Object3D[] = [], hide = (o: Object3D) => { if (o.visible) { o.visible = false; hidden.push(o) } }
    for (const m of moving) hide(m)
    this.scene.traverseVisible(o => { if (o instanceof Sprite || o instanceof Points) hidden.push(o) })
    for (const o of hidden) o.visible = false
    const maker = new PMREMGenerator(this.renderer), target = maker.fromScene(this.scene, 0.01, 0.1, 60, { size: 256, position: new Vector3(...FROM[room]) })
    maker.dispose()
    for (const o of hidden) o.visible = true
    old?.target.dispose()
    this.taken.set(room, { target, key })
    this.scene.environment = target.texture
  }
  dispose(): void { for (const { target } of this.taken.values()) target.dispose(); this.taken.clear(); this.room = '' }
}
