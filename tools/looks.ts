import { createHash } from 'node:crypto'
import { ITEMS } from '../src/sim/catalog'
import { goods } from '../src/three/items'

/** A fingerprint of every item's model, to tell whether the pictures in the ledger still match. */
export function looks(): string {
  const h = createHash('sha256')
  for (const { id } of ITEMS) { h.update(id); for (const name of ['position', 'color', 'surf']) h.update(Array.from(goods(id).getAttribute(name).array, x => Math.round(x * 2000)).join()) }
  return h.digest('hex')
}
