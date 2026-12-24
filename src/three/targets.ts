import { byId } from '../sim/catalog'
import { ANVIL, BENCH, COUNTER, FORGE, type Point, RACK, type Rect, rect, SHELVES, shelfRect } from '../sim/layout'
import { atCounter, type ShopCommand, whereIs } from '../sim/shop'
import type { GameState } from '../sim/types'
import { blocked, hasWorkshop } from '../sim/paths'

export type Act = ShopCommand | { type: 'open'; what: 'shelf' | 'rack' | 'haggle' | 'forge' | 'bench' | 'mend'; shelf?: number; helper?: string }
export interface Target { id: string; label: string; box: Rect; /** Height of the marker. */ y: number; act: Act; behind?: boolean; /** Gives way to a customer at the counter. */ yields?: boolean }

const REACH = 1.5

/** Everything E could act on right now, given what is in your hands. */
export function targets(s: GameState): Target[] {
  const { hands, crates, shelves, carry } = s.world!
  const held = hands && byId(hands.item).name
  const out: Target[] = []
  const c = atCounter(s)
  if (c) out.push({ id: 'counter', behind: true, y: 1.5, box: COUNTER, ...(c.haggle ? { label: `Talk to ${c.name}`, act: { type: 'open', what: 'haggle' } } : { label: c.haggles ? `Haggle with ${c.name}` : `Serve ${c.name}`, act: { type: 'serve' } }) })
  for (const x of crates) if (!hands || (hands.item === x.item && hands.qty < carry)) out.push({ id: x.id, label: `Take ${byId(x.item).name} x${x.qty}`, y: 0.9, box: rect(x.x, x.z, 0.6, 0.6), act: { type: 'takeCrate', crate: x.id } })
  shelves.forEach((_, i) => out.push({ id: `shelf${i}`, y: 2.3, box: shelfRect(SHELVES[i]), label: hands ? `Put ${held} on the shelf` : 'Look at the shelf', act: hands ? { type: 'shelve', shelf: i } : { type: 'open', what: 'shelf', shelf: i } }))
  if (hasWorkshop(s)) {
    for (const [id, r] of [['forge', FORGE], ['anvil', ANVIL]] as const) out.push({ id, y: id === 'forge' ? 1.6 : 1, box: r, label: 'Work at the forge', act: { type: 'open', what: 'forge' } })
    out.push({ id: 'potions', y: 1.9, box: BENCH, label: 'Work at the potion bench', act: { type: 'open', what: 'bench' } })
  }
  for (const h of s.world!.helpers) if (h.kind === 'golem' && h.wear >= 25) { const p = whereIs(h, s.tick); out.push({ id: h.id, yields: true, y: 2.2, box: rect(p.x, p.z, 0.8, 0.8), label: `Mend ${h.name} (${Math.round(h.wear)}% worn)`, act: { type: 'open', what: 'mend', helper: h.id } }) }
  out.push({ id: 'rack', y: 2.3, box: RACK, label: hands ? `Store ${held}` : 'Take from the storeroom', act: hands ? { type: 'stow' } : { type: 'open', what: 'rack' } })
  return out
}

/** The closest thing within reach that you roughly face. */
export function bestTarget(all: Target[], [x, z]: Point, [fx, fz]: Point, walls?: Rect[]): Target | null {
  let best: Target | null = null, score = Infinity, customer: Target | null = null
  for (const t of all) {
    if (t.behind && x < t.box.x1) continue
    const nx = Math.min(t.box.x1, Math.max(t.box.x0, x)) - x, nz = Math.min(t.box.z1, Math.max(t.box.z0, z)) - z
    const d = Math.hypot(nx, nz)
    if (d > REACH || blocked([x, z], [x + nx, z + nz], walls)) continue
    const facing = d < 0.01 ? 1 : (nx * fx + nz * fz) / d
    if (facing < 0.1 && d > 0.45) continue
    if (t.behind) customer = t
    const n = d + (1 - facing) * 0.8
    if (n < score) { score = n; best = t }
  }
  return best?.yields && customer ? customer : best
}
