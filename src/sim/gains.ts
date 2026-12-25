import { ITEMS } from './catalog'
import { effect } from './cellar'
import { CHOICES, gain } from './choices'
import { rent, wageOf } from './costs'
import { golemPace, jobLocked, JOBS, plinths, serveTime, wearOf } from './helpers'
import { BULK, DEAL } from './market'
import { MARK, RECIPES } from './craft'
import { purses, stallRoom } from './night'
import { ALL_UPGRADES, sellsToYou, visitsPerDay } from './shop'
import { DAY, dayOf } from './state'
import type { GameState } from './types'

/** One number an upgrade changes in this very shop. `better` is whether the change is welcome. */
export interface Change { label: string; now: number; then: number; unit: '' | '%' | 'min' | 'days'; better: boolean }
export interface Gain { changes: Change[]; /** Days until it has paid for itself, where that can be told. */ days: number | null }

const has = (s: GameState, id: string) => s.upgrades.includes(id)
const helpers = (s: GameState, kind: string) => s.world!.helpers.filter(h => h.kind === kind)
const MEASURES: { label: string; unit?: Change['unit']; less?: boolean; of(s: GameState): number }[] = [
  { label: 'Customers a day', of: s => Math.round(visitsPerDay(s)) },
  { label: 'What customers pay', unit: '%', of: s => Math.round(effect(s, 'pay') * 100) },
  { label: 'Places on shelves', of: s => s.world!.shelves.flat().length },
  { label: 'Storage', of: s => s.shop.capacity },
  { label: 'Goods you can order', of: s => ITEMS.filter(i => sellsToYou(s, i.id)).length },
  { label: 'Beds for goblins', of: s => s.world!.slots },
  { label: 'Plinths for golems', of: plinths },
  { label: 'Jobs to hand out', of: s => JOBS.filter(j => !jobLocked(s, j)).length + (jobLocked(s, 'any') ? 0 : 1) },
  { label: 'Goods you can make', of: s => (has(s, 'workshop') ? RECIPES.length : 0) },
  { label: 'Units in a crate you carry', of: s => s.world!.carry },
  { label: 'Crates you carry', of: s => (s.world!.boots ? 2 : 1) },
  { label: 'Your walking speed', unit: '%', of: s => (s.world!.boots ? 125 : 100) },
  { label: 'Goblin speed', unit: '%', of: s => (has(s, 'shoes') ? 120 : 100) },
  { label: 'With customers waiting', unit: '%', of: s => (has(s, 'shoes') ? 160 : 100) },
  { label: 'A helper serves in', unit: 'min', less: true, of: s => serveTime(s) },
  { label: 'Work until a golem stops', unit: 'days', of: s => Math.round(100 / wearOf(s) / DAY * 10) / 10 },
  { label: 'Golem speed', unit: '%', of: s => Math.round(golemPace(s) * 100) },
  { label: 'Speed of a worn golem', unit: '%', of: s => Math.round(golemPace(s) * (has(s, 'plating') ? 100 : 60)) },
  { label: 'Goblin wages a night', less: true, of: s => helpers(s, 'goblin').reduce((a, h) => a + wageOf(s, h), 0) },
  { label: 'Price of a large order', unit: '%', less: true, of: s => (has(s, 'bulk') ? 100 - BULK.off * 100 : 100) },
  { label: 'One kind of goods, every day', unit: '%', less: true, of: s => (has(s, 'partner') ? 100 - DEAL * 100 : 100) },
  { label: 'Worth of what helpers make', unit: '%', of: s => (has(s, 'mark') ? 100 + MARK * 100 : 100) },
  { label: 'An even chance on a mission', unit: '%', of: s => (has(s, 'renown') ? 70 : 50) },
  { label: 'Goods on your stall', of: s => stallRoom(s) },
  { label: 'Gold a stranger carries, at most', of: s => purses(s)[1] },
  { label: 'Rent a night', less: true, of: s => rent(s) },
]

/** The shop as it would be with this. Nothing in the real one changes. */
function withIt(s: GameState, id: string): GameState {
  const w = s.world!, t: GameState = { ...s, upgrades: [...s.upgrades], shop: { ...s.shop }, world: { ...w, shelves: [...w.shelves], stands: [...w.stands] } }
  if (CHOICES.some(c => c.pair.some(p => p.id === id))) { gain(t, id); return t }
  t.upgrades.push(id)
  // Hiring a champion rolls dice and touches more than this copy covers.
  if (!id.startsWith('champion')) ALL_UPGRADES.find(u => u.id === id)!.effect(t)
  return t
}

/** What was sold over the counter in the last week, per day. */
export function week(s: GameState): { taken: number; earned: number } | null {
  const today = dayOf(s.tick), days = Math.min(7, today - 1)
  if (days < 2) return null
  let taken = 0, cost = 0
  for (const e of s.ledger) {
    const d = dayOf(e.tick)
    if (d < today && d >= today - days && (e.cause.kind === 'sale' || e.cause.kind === 'haggle')) { taken += e.amount; cost += e.cause.cogs ?? 0 }
  }
  return { taken: taken / days, earned: (taken - cost) / days }
}

/** The shop once everything this one needs has been bought. */
function ready(s: GameState, id: string): GameState {
  const need = ALL_UPGRADES.find(u => u.id === id)?.after
  return need && !s.upgrades.includes(need) ? withIt(ready(s, need), need) : s
}
/** What an upgrade or a choice would change in this shop. What it needs first is taken as bought. Pass `lately` when asking about many at once. */
export function gainOf(shop: GameState, id: string, cost = 0, lately = week(shop)): Gain {
  const s = ready(shop, id)
  const t = withIt(s, id)
  const changes = MEASURES.flatMap(m => { const now = m.of(s), then = m.of(t); return now === then ? [] : [{ label: m.label, now, then, unit: m.unit ?? '' as const, better: m.less ? then < now : then > now }] })
  const guests = visitsPerDay(t) / visitsPerDay(s), pay = effect(t, 'pay') / effect(s, 'pay')
  let days: number | null = null
  if (cost && lately && (guests > 1.001 || pay > 1.001)) {
    // More customers buy as the others do, and a higher price is all profit.
    const more = lately.earned * (guests - 1) + lately.taken * (pay - 1) - (rent(t) - rent(s))
    if (more > 0) days = Math.max(1, Math.ceil(cost / more))
  }
  return { changes, days }
}
