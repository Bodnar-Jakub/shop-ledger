import type { BufferGeometry } from 'three'
import { ARMS } from './arms'
import { detail } from './models'
import { WARES } from './wares'

/** Everything the shop sells, about as large as a hand to a forearm. Each stands on y = 0 and faces +z. The pictures in the ledger are taken of these. */
const cache = new Map<string, BufferGeometry>()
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
