import { type BufferGeometry, Group, type InstancedMesh, type Matrix4, Mesh, MeshBasicMaterial, type MeshStandardMaterial } from 'three'
import { heap, mesh, model, spot, unheap } from './models'

/** What stands or hangs somewhere for its own sake, from the street models: its name, and where it is. */
export type Prop = [node: string, x: number, y: number, z: number, turn?: number, scale?: number]
const shape = (node: string, rich: boolean) => model('street', rich ? node : `${node}@low`)
/** One prop that moves by itself. */
export function piece(node: string, material: MeshStandardMaterial): Mesh { const m = mesh(shape(node, true), material); m.userData.node = node; return m }
/** Shows the lighter or the full shape of a piece. */
export function coarse(m: Mesh, rich: boolean): void {
  const g = shape(m.userData.node as string, rich)
  m.geometry = g
  for (const o of m.children) if (o instanceof Mesh && g.userData.glass) o.geometry = g.userData.glass
}
const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false })
/** Too small, too thin or too high up for a shadow that anyone would miss. */
const FLAT = new Set(['strewn', 'feeder', 'bunting', 'crossing', 'line', 'line_long', 'papers', 'papers_long', 'embers', 'slate', 'counterset', 'lamp', 'candles', 'snowcap'])
/** Many props that never move. They are kept in stretches of street, so what is out of sight is not drawn, and their shadows are cast by the lighter shapes. */
export class Props {
  readonly root = new Group()
  private drawn: Group[] = []
  constructor(private readonly all: Prop[], private readonly material: MeshStandardMaterial, rich = true) { this.quality(rich) }
  quality(rich: boolean): void {
    for (const g of this.drawn.splice(0)) unheap(g)
    const parts = new Map<number, Prop[]>()
    for (const p of this.all) { const k = Math.floor(p[1] / 7); parts.set(k, [...(parts.get(k) ?? []), p]) }
    const lie = (some: Prop[], fine: boolean) => some.map(([node, x, y, z, turn = 0, scale = 1]): [BufferGeometry, Matrix4] => [shape(node, fine), spot(x, y, z, turn, scale)])
    for (const some of parts.values()) {
      const seen = heap(lie(some, rich), this.material, false), dark = rich ? some.filter(p => !FLAT.has(p[0])) : []
      this.drawn.push(seen)
      if (dark.length) { const cast = heap(lie(dark, false), this.material); for (const o of [...cast.children]) { const m = o as InstancedMesh; if (m.castShadow) m.material = unseen; else { m.removeFromParent(); m.dispose() } } this.drawn.push(cast) }
    }
    this.root.add(...this.drawn)
  }
}
