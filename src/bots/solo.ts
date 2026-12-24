import { byId } from '../sim/catalog'
import { nextPayment } from '../sim/campaign'
import { dailyBills } from '../sim/costs'
import { HIRE_FEE } from '../sim/helpers'
import { browseSpot, RACK, START, type Point } from '../sim/layout'
import { wholesalePrice } from '../sim/market'
import { applyShop, atCounter, newShop, sellsToYou, ALL_UPGRADES, type ShopCommand, tickShop } from '../sim/shop'
import { DAY } from '../sim/state'
import type { GameState } from '../sim/types'
import { incoming, inStore, onShelves } from '../sim/world'

/** Metres walked per tick, allowing for turning and going around things. */
const PACE = 2.3
const RACK_SPOT: Point = [(RACK.x0 + RACK.x1) / 2, -7.6]
const PLAN = ['basket', 'shelf2', 'supplier1', 'sign1', 'rack', 'shelf3', 'supplier2', 'sign2', 'boots', 'shelf4']
/** With helpers, the first hires come once the shop has goods worth carrying. */
const CREW_PLAN = ['basket', 'shelf2', 'supplier1', 'nook', 'sign1', 'training', 'beds', 'rack', 'shelf3', 'orderbook', 'supplier2', 'loft', 'sign2', 'workshop', 'tools', 'shoes', 'shelf4', 'crier']

export interface SoloStats { worked: number; pay: boolean }
/** Plays the solo shop by hand, walking between everything it does. */
export function solo(seed: number, days: number, style: { haggles: boolean; idle?: boolean; hires?: boolean; /** Ticks lost between jobs to thinking, looking around and the ledger. */ slow?: number } = { haggles: true }, each?: (s: GameState) => void): { s: GameState; worked: number } {
  const s = newShop(seed), w = s.world!, plan = style.hires ? CREW_PLAN : PLAN
  let at: Point = START, busy = 0, worked = 0, next: ShopCommand | null = null
  const go = (to: Point, c: ShopCommand, work = 1) => {
    const t = Math.ceil(Math.hypot(to[0] - at[0], to[1] - at[1]) / (PACE * (w.boots ? 1.25 : 1))) + work + (style.slow ?? 0)
    at = to
    busy = s.tick + t
    next = c
    worked += t
  }
  const shelfFor = (item: string) => {
    const same = w.shelves.findIndex(x => x.some(p => p?.item === item && p.qty < 10))
    return same >= 0 ? same : onShelves(s, item) ? -1 : w.shelves.findIndex(x => x.some(p => !p))
  }
  const decide = () => {
    const c = atCounter(s)
    const h = s.haggles[0]
    if (h) {
      const target = Math.round(h.offer * 1.1)
      return go(START, h.patience < 2 || h.offer >= h.clerkPrice ? { type: 'haggleCounter', id: h.id, price: h.offer } : { type: 'haggleCounter', id: h.id, price: target }, 8)
    }
    if (c && !(c.haggles && !style.haggles)) return go(START, { type: 'serve' }, 2)
    if (w.hands) {
      const i = shelfFor(w.hands.item)
      return i >= 0 ? go(browseSpot(i, 0), { type: 'shelve', shelf: i }) : go(RACK_SPOT, { type: 'stow' })
    }
    for (const id of new Set([...w.crates.map(x => x.item), ...Object.keys(s.stock)])) {
      if (onShelves(s, id) > 3 || shelfFor(id) < 0) continue
      const crate = w.crates.find(x => x.item === id)
      if (crate) return go([crate.x, crate.z], { type: 'takeCrate', crate: crate.id })
      if (inStore(s, id) > 0) return go(RACK_SPOT, { type: 'takeStore', item: id }, 2)
    }
    if (w.crates.length) return go([w.crates[0].x, w.crates[0].z], { type: 'takeCrate', crate: w.crates[0].id })
  }
  const manage = () => {
    const keep = dailyBills(s) + 20
    const up = ALL_UPGRADES.find(u => u.id === plan.find(id => !s.upgrades.includes(id)))
    if (up && s.gold > up.cost + keep + 120) applyShop(s, { type: 'upgrade', id: up.id })
    if (!up || s.gold > 900) { const due = nextPayment(s); if (due && s.gold > due + 400) applyShop(s, { type: 'payDebt', amount: due }) }
    if (style.hires && w.candidates.length && w.helpers.length < w.slots && s.gold > HIRE_FEE + keep + 100) {
      applyShop(s, { type: 'hire', id: w.candidates[0].id })
      const n = w.helpers.length
      applyShop(s, { type: 'setJob', helper: w.helpers[n - 1].id, job: n % 2 || !s.upgrades.includes('training') ? 'carry' : 'counter' })
    }
    const slots = w.shelves.length * 6
    const goods = ['bread', 'salve', 'dagger', 'herbs', 'cap', 'cheese', 'healing', 'twine', 'iron_sword', 'buckler', 'honey', 'antidote', 'leather', 'boots', 'gloves', 'trail_rations', 'iron', 'short_bow', 'mace', 'leather_vest', 'silver_ring', 'spiced_wine', 'silk', 'war_axe'].filter(i => sellsToYou(s, i)).slice(0, slots)
    for (const item of goods) {
      const have = (s.stock[item]?.qty ?? 0) + w.deliveries.reduce((a, d) => a + (d.item === item ? d.qty : 0), 0)
      const want = byId(item).basePrice < 16 ? 10 : byId(item).basePrice < 40 ? 6 : 3
      if (have > want / 2) continue
      const qty = Math.min(want - have, Math.floor((s.gold - keep) / wholesalePrice(s, item)), s.shop.capacity - incoming(s) - Object.values(s.stock).reduce((a, l) => a + l.qty, 0))
      if (qty > 0) applyShop(s, { type: 'order', item, qty })
    }
  }
  while (s.tick < days * DAY && s.campaign.mode !== 'bankrupt') {
    tickShop(s)
    each?.(s)
    if (style.idle || s.tick < busy) continue
    if (next) { applyShop(s, next); next = null }
    if (s.tick % 10 === 0) manage()
    decide()
  }
  return { s, worked }
}

const SEEDS = process.argv[1]?.endsWith('solo.ts') ? Array.from({ length: 24 }, (_, i) => i) : []
if (SEEDS.length) for (const idle of [true, false]) for (const days of [3, 10, 25]) {
  const med = (f: (x: ReturnType<typeof solo>) => number) => games.map(f).sort((a, b) => a - b)[Math.floor(SEEDS.length / 2)]
  const games = SEEDS.map(i => solo(i, days, { haggles: true, idle }))
  const last = (x: { s: GameState }) => x.s.lastStats
  console.log(idle ? 'idle' : 'solo', `day ${days}`, 'gold', med(g => g.s.gold), 'upgrades', med(g => g.s.upgrades.length), 'milestone', med(g => g.s.campaign.milestone), 'busy', `${Math.round(med(g => g.worked / g.s.tick) * 100)}%`,
    'visitors', med(g => last(g).visitors), 'sales', med(g => last(g).sales), 'none', med(g => last(g).noStock), 'dear', med(g => last(g).tooDear), 'left', med(g => last(g).leftQueue), 'bankrupt', games.filter(g => g.s.campaign.mode === 'bankrupt').length)
}
