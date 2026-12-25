import { byId } from '../sim/catalog'
import { freeStars, perkLocked, waiting } from '../sim/feats'
import { applyRelics, awake, type Relics, relicFed, relicMission, relicNight, relicsDaily, relicSale, PLACES } from '../sim/relics'
import { applyShop } from '../sim/shop'
import { PERKS } from '../sim/stars'
import { DAY, dayOf } from '../sim/state'
import type { GameState } from '../sim/types'

const SALES = ['sale', 'haggle', 'night']
/** What a set of relics would have added to the last days' sales. Nothing in the shop is touched. */
export function setWorth(s: GameState, set: (string | null)[], days = 3, owned: Record<string, number> = s.world!.relics.owned, hand = false): number {
  const from = s.tick - days * DAY, relics: Relics = structuredClone(s.world!.relics)
  Object.assign(relics, { open: true, owned: { ...owned }, places: set.map(id => ({ id, day: 0 })), marks: 0, embers: 0, earned: {} })
  const t = { ...s, ledger: [], log: [], world: { ...s.world!, relics } } as GameState
  const past = [...s.ledger.filter(e => e.tick > from).map(e => ({ tick: e.tick, e, won: null as boolean | null })), ...s.missionReports.filter(r => r.tick > from).map(r => ({ tick: r.tick, e: null, won: r.success as boolean | null }))].sort((a, b) => a.tick - b.tick)
  let day = 0, night = 0
  for (const { tick, e, won } of past) {
    t.tick = tick
    if (dayOf(tick) !== day) { day = dayOf(tick); if (night) relicNight(t, night); night = 0; relicsDaily(t) }
    if (won !== null) relicMission(t, won)
    if (!e) continue
    const { kind, item, qty = 1, clerk } = e.cause
    if (kind === 'fed') relicFed(t, tick % 3 === 0)
    if (!SALES.includes(kind) || !item) continue
    if (kind === 'night') night += qty
    relicSale(t, { item, qty, total: e.amount, mine: hand || !clerk, kind })
  }
  return t.ledger.reduce((a, e) => a + (e.cause.kind === 'relic' ? e.amount : 0), 0)
}
/** Fills the places one after another with whatever adds most, then tries each swap once. */
export function bestSet(s: GameState, places = s.world!.relics.places.length, owned = s.world!.relics.owned, days = 3): (string | null)[] {
  const ids = Object.keys(owned), set: (string | null)[] = Array(places).fill(null)
  let best = 0
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < places; i++) for (const id of ids) {
    if (set.includes(id)) continue
    const next = set.map((x, j) => (j === i ? id : x)), v = setWorth(s, next, days, owned)
    if (v > best) { best = v; set[i] = id }
  }
  return set
}

const FIRST = ['showcase', 'helping', 'thrifty', 'loud', 'cart', 'corner', 'carts', 'danger', 'ear', 'friendly', 'early', 'master', 'straps', 'eye', 'joints']
/** Collects what was earned, buys perks, and puts whatever sold best in the showcase. */
export function spendStars(s: GameState): void {
  if (waiting(s).length) applyShop(s, { type: 'collectAll' })
  for (const id of FIRST) while (freeStars(s) && PERKS.some(p => p.id === id) && !perkLocked(s, id)) if (!applyShop(s, { type: 'buyPerk', id }).ok) break
  if (!s.world!.stars.perks.showcase) return
  const sold = new Map<string, number>(), from = s.tick - 3 * DAY
  for (const e of s.ledger) if (e.tick > from && e.cause.kind === 'sale') sold.set(e.cause.item!, (sold.get(e.cause.item!) ?? 0) + e.amount)
  const item = [...sold].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (item && s.world!.stars.showcase?.item !== byId(item).id) applyShop(s, { type: 'setShowcase', item })
}
/** Keeps the case as large as it can afford. `best` works out its set from past sales, `any` shows whatever it found first. */
export function tendCase(s: GameState, how: 'best' | 'any', spare: number): void {
  const r = s.world!.relics
  if (!r.open) return
  while (PLACES[r.places.length] !== undefined && s.gold - spare > PLACES[r.places.length]) if (!applyRelics(s, { type: 'buyPlace' }).ok) break
  if (how === 'any') { r.places.forEach((p, place) => { const id = Object.keys(r.owned).find(x => !r.places.some(q => q.id === x)); if (!p.id && id) applyRelics(s, { type: 'showRelic', place, id }) }); return }
  if (!r.fresh.length && awake(s.world) && dayOf(s.tick) % 5) return
  applyRelics(s, { type: 'seenRelics' })
  const set = bestSet(s)
  r.places.forEach((p, place) => { if (p.id && p.id !== set[place]) applyRelics(s, { type: 'showRelic', place, id: null }) })
  set.forEach((id, place) => { if (id && r.places[place].id !== id) applyRelics(s, { type: 'showRelic', place, id }) })
}
