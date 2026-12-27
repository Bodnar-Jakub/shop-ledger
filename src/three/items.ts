import { BoxGeometry, type BufferGeometry } from 'three'
import { ARMS } from './arms'
import { detail } from './models'
import { WARES } from './wares'

/** Everything the shop sells, about as large as a hand to a forearm. Each stands on y = 0 and faces +z. The pictures in the ledger are taken of these. */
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
const ALL = { ...ARMS, ...WARES }
export const ITEM_IDS = Object.keys(ALL)
let plain = false
/** Low graphics put rougher models on shelves, stalls and in crates. Returns whether that changed, so what stands there can be built again. */
export function rougher(on: boolean): boolean { const changed = plain !== on; plain = on; return changed }
export function goods(id: string, rough = plain): BufferGeometry {
  const key = rough ? `${id} rough` : id
  let g = cache.get(key)
  if (!g) {
    detail.rough = rough
    try { cache.set(key, (g = ALL[id]())) } finally { detail.rough = false }
  }
  return g
}
