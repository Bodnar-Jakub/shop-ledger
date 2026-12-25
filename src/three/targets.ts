import { isStrong, openTalents } from '../sim/goblins'
import { classOf, TRADES } from '../sim/classes'
import { byId } from '../sim/catalog'
import { appetite, cellarOpen } from '../sim/cellar'
import { championAt } from '../sim/champion'
import { ANVIL, BENCH, BOARD, COUNTER, FORGE, HATCH, type Point, PRICE_BOARD, RACK, RIVAL_COUNTER, nightRect, stallRect, type Rect, rect, SHELVES, shelfRect } from '../sim/layout'
import { nextBuyer, phase, waitingAt } from '../sim/night'
import { RIVAL, rivalOpen, STALLS } from '../sim/rival'
import { atCounter, room, type ShopCommand, whereIs } from '../sim/shop'
import { STANDS, takes } from '../sim/stands'
import type { GameState } from '../sim/types'
import { blocked, hasWorkshop } from '../sim/paths'

export type Act = ShopCommand | { type: 'open'; what: 'shelf' | 'rack' | 'haggle' | 'forge' | 'bench' | 'mend' | 'goblin' | 'cellar' | 'deals' | 'champion' | 'rival' | 'stall' | 'night'; shelf?: number; helper?: string; champion?: string; stall?: number }
export interface Target { id: string; label: string; box: Rect; /** Height of the marker. */ y: number; act: Act; behind?: boolean; /** Gives way to a customer at the counter. */ yields?: boolean; /** Only walking by, so it must not take a press meant for what stands there. */ passing?: boolean }

const REACH = 1.5

/** Everything E could act on right now, given what is in your hands. */
export function targets(s: GameState): Target[] {
  const { hands, crates, shelves, stands } = s.world!
  const held = hands && byId(hands.item).name
  const out: Target[] = []
  const c = atCounter(s)
  if (c) out.push({ id: 'counter', behind: true, y: 1.5, box: COUNTER, ...(c.haggle ? { label: `Talk to ${c.name}`, act: { type: 'open', what: 'haggle' } } : { label: `${c.haggles ? 'Haggle with' : 'Serve'} ${c.name}, ${TRADES[classOf(s, c.name)].name.toLowerCase()}`, act: { type: 'serve' } }) })
  for (const x of crates) if (room(s, x.item) > 0) out.push({ id: x.id, label: `Take ${byId(x.item).name} x${x.qty}`, y: 0.9, box: rect(x.x, x.z, 0.6, 0.6), act: { type: 'takeCrate', crate: x.id } })
  shelves.forEach((_, i) => {
    const st = stands[i], called = st.kind === 'plain' ? 'shelf' : STANDS[st.kind].name.toLowerCase()
    out.push({ id: `shelf${i}`, y: 2.3, box: shelfRect(SHELVES[i]), label: !hands ? `Look at the ${called}` : takes(st, hands.item) ? `Put ${held} ${st.kind === 'bins' || st.kind === 'case' || st.kind === 'potions' ? 'in' : 'on'} the ${called}` : `${STANDS[st.kind].name}: ${STANDS[st.kind].text.toLowerCase()}`, act: hands ? { type: 'shelve', shelf: i } : { type: 'open', what: 'shelf', shelf: i } })
  })
  if (hasWorkshop(s)) {
    for (const [id, r] of [['forge', FORGE], ['anvil', ANVIL]] as const) out.push({ id, y: id === 'forge' ? 1.6 : 1, box: r, label: 'Work at the forge', act: { type: 'open', what: 'forge' } })
    out.push({ id: 'potions', y: 1.9, box: BENCH, label: 'Work at the potion bench', act: { type: 'open', what: 'bench' } })
  }
  for (const h of s.world!.helpers) if (h.kind === 'golem' && (h.wear >= 25 || (h.wear >= 1 && h.job !== 'rest' && h.body !== 'guardian' && !isStrong(s, h)))) { const p = whereIs(h, s.tick); out.push({ id: h.id, yields: true, y: 2.2, box: rect(p.x, p.z, 0.8, 0.8), label: `Mend ${h.name} (${Math.round(h.wear)}% worn)`, act: { type: 'open', what: 'mend', helper: h.id } }) }
  for (const h of s.world!.helpers) if (h.kind === 'goblin' && (h.soul.ask || openTalents(h).length)) { const p = whereIs(h, s.tick); out.push({ id: h.id, yields: true, passing: p.walking, y: 1.7, box: rect(p.x, p.z, 0.7, 0.7), label: `Talk to ${h.name}`, act: { type: 'open', what: 'goblin', helper: h.id } }) }
  if (cellarOpen(s)) {
    const full = s.world!.cellar.eaten >= appetite(s)
    out.push({ id: 'hatch', y: 0.7, box: HATCH, ...(hands && !full ? { label: `Feed ${held} to whatever is down there`, act: { type: 'feed' } } : { label: full ? 'It is full until tomorrow' : 'Look into the cellar', act: { type: 'open', what: 'cellar' } }) })
  }
  if (s.upgrades.includes('board')) out.push({ id: 'board', y: 2.2, box: BOARD, label: `Read the notice board (${s.opportunities.length})`, act: { type: 'open', what: 'deals' } })
  if (rivalOpen(s)) {
    out.push({ id: 'prices', y: 2.05, box: PRICE_BOARD, label: `Read the prices of ${RIVAL.name}`, act: { type: 'open', what: 'rival' } })
    out.push({ id: 'rival', y: 1.7, box: RIVAL_COUNTER, label: `Talk to ${RIVAL.keeper}`, act: { type: 'open', what: 'rival' } })
  }
  s.world!.rival.stalls.forEach((b, i) => out.push({ id: `stall${i}`, y: 1.55, box: stallRect(i), label: b.left ? `Look at today's bargain: ${byId(b.item).name}` : `${STALLS[i].keeper} is sold out until tomorrow`, act: { type: 'open', what: 'stall', stall: i } }))
  const when = phase(s), mine = s.world!.night.stall
  if (when === 'before' || when === 'open') {
    const b = nextBuyer(mine), others = waitingAt(mine).length - 1
    out.push({ id: 'night', y: 1.55, box: nightRect(0), ...(b ? { label: `Sell ${byId(b.item).name}${b.qty > 1 ? ` x${b.qty}` : ''}${others > 0 ? `, ${others} more waiting` : ''}`, act: { type: 'sellNight' } } : { label: mine ? 'Look after your stall' : 'Rent this stall for the night market', act: { type: 'open', what: 'night' } }) })
  }
  for (const c of s.champions) {
    const { here, path, t1 } = championAt(s, c), [x, z] = path.at(-1)!
    if (here && s.tick >= t1) out.push({ id: c.id, y: 2.2, box: rect(x, z, 0.5, 0.5), label: `Talk to ${c.name}`, act: { type: 'open', what: 'champion', champion: c.id } })
  }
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
    const n = d + (1 - facing) * 0.8 + (t.passing ? 0.7 : 0)
    if (n < score) { score = n; best = t }
  }
  return best?.yields && customer ? customer : best
}
