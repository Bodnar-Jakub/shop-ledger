import { byId } from './catalog'
import { crateSpot } from './layout'
import { log } from './log'
import { nextId } from './state'
import { addStock, space } from './stock'
import type { GameState } from './types'
import { CRATE_SIZE, incoming } from './world'

/** Ticks before something bought from a deal reaches the yard. */
export const CART = 60

/** How many places the yard has for crates before they share one. */
const PLACES = 17
/** Goods are put down in the yard, a crate at a time. What stands there with room for more of the same is filled first. */
export function arrive(s: GameState, item: string, qty: number, unit: number, quiet = false): void {
  if (qty <= 0) return
  const w = s.world!
  addStock(s, item, qty, unit)
  const yard = new Set(Array.from({ length: PLACES + 1 }, (_, i) => crateSpot(i).join()))
  let left = qty
  for (const c of w.crates) if (left > 0 && c.item === item && c.qty < CRATE_SIZE && yard.has(`${c.x},${c.z}`)) {
    const n = Math.min(left, CRATE_SIZE - c.qty)
    c.qty += n
    left -= n
  }
  for (; left > 0; left -= CRATE_SIZE) {
    const used = new Set(w.crates.map(c => `${c.x},${c.z}`))
    let i = 0
    while (i < PLACES && used.has(crateSpot(i).join())) i++
    const [x, z] = crateSpot(i)
    w.crates.push({ id: nextId(s, 'b'), item, qty: Math.min(left, CRATE_SIZE), x, z })
  }
  if (!quiet) log(s, 'info', `${byId(item).name} x${qty} arrived in the yard`)
}

/** Room left once everything on its way has arrived. */
export const freeSpace = (s: GameState) => Math.max(0, space(s) - (s.world ? incoming(s) : 0))
/** Loot: into the yard, or straight into stock where there is none. */
export const bringIn = (s: GameState, item: string, qty: number) => (s.world ? arrive(s, item, qty, 0, true) : addStock(s, item, qty, 0))
/** Bought goods: by cart, or straight into stock where there is no yard. */
export function send(s: GameState, item: string, qty: number, unit: number): void {
  if (s.world) s.world.deliveries.push({ item, qty, unit, at: s.tick + CART })
  else addStock(s, item, qty, unit)
}
