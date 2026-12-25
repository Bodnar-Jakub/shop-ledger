import { spendStars, tendCase } from './builds'
import { openTalents, WISHES } from '../sim/goblins'
import { byId, CATEGORIES, ITEMS } from '../sim/catalog'
import { ONLY } from '../sim/classes'
import { nextPayment } from '../sim/campaign'
import { openChoices } from '../sim/choices'
import { dailyBills } from '../sim/costs'
import { HIRE_FEE } from '../sim/helpers'
import { browseSpot, NIGHT_STALL, RACK, START, type Point } from '../sim/layout'
import { wholesalePrice } from '../sim/market'
import { applyShop, atCounter, newShop, sellsToYou, ALL_UPGRADES, type ShopCommand, tickShop } from '../sim/shop'
import { DAY, dayOf } from '../sim/state'
import { netByDay } from '../sim/reports'
import { freeFor, holds, takes } from '../sim/stands'
import { buyoutPrice, rivalOpen } from '../sim/rival'
import { nightPrice, nightRent, nightRoom, nightTakers, phase, sought, spare } from '../sim/night'
import { appetite, cellarOpen } from '../sim/cellar'
import { feeOf } from '../sim/opportunities'
import { bestMission, gearPower, SLOTS } from '../sim/champion'
import { available } from '../sim/stock'
import { freeSpace } from '../sim/yard'
import { marketPrice } from '../sim/market'
import type { GameState } from '../sim/types'
import { incoming, inStore, onShelves } from '../sim/world'

/** Metres walked per tick, allowing for turning and going around things. */
const PACE = 2.3
const RACK_SPOT: Point = [(RACK.x0 + RACK.x1) / 2, -7.6]
const PLAN = ['basket', 'shelf2', 'supplier1', 'sign1', 'rack', 'shelf3', 'supplier2', 'sign2', 'boots', 'shelf4']
/** With helpers, the first hires come once the shop has goods worth carrying. */
const CREW_PLAN = ['basket', 'shelf2', 'supplier1', 'nook', 'sign1', 'training', 'beds', 'rack', 'shelf3', 'orderbook', 'supplier2', 'loft', 'sign2', 'workshop', 'tools', 'shoes', 'shelf4', 'crier']

/** The dearest goods of each kind that this much gold can keep in stock, one of them of use to everyone. */
export function rich(s: GameState, slots: number): string[] {
  const share: Record<string, number> = { food: 0.22, materials: 0.12, potions: 0.2, weapons: 0.16, armor: 0.16, curios: 0.14 }
  return Object.entries(share).flatMap(([kind, x]) => {
    const all = ITEMS.filter(i => i.category === kind && sellsToYou(s, i.id) && i.basePrice * 6 < Math.max(200, s.gold)).sort((a, b) => b.basePrice - a.basePrice)
    const best = all.slice(0, Math.max(1, Math.round(slots * x))), open = all.find(i => !ONLY[i.id])
    if (open && !best.includes(open)) best[best.length - 1] = open
    return best.map(i => i.id)
  })
}

export interface SoloStats { worked: number; pay: boolean }
/** Plays the solo shop by hand, walking between everything it does. */
export function solo(seed: number, days: number, style: { haggles: boolean; /** Takes the first offer of whoever haggles. */ accepts?: boolean; /** Keeps a stall at the night market: by hand, or left to the goblin. */ nights?: 'hand' | 'goblin'; /** Which of the two it takes at each milestone, or none. */ picks?: 0 | 1 | -1; idle?: boolean; hires?: boolean; /** What it bothers with besides the shop. */ feeds?: boolean; deals?: boolean; hero?: boolean; /** Plays to the end: later upgrades and costlier goods. */ far?: boolean; /** Rebuilds two shelves as furniture and widens them all. */ stands?: boolean; /** Walks to the stalls each day for goods it sells anyway. */ stalls?: boolean; /** Keeps its prices just below the rival's. */ follows?: boolean; /** Buys the rival out once it can. */ buyout?: boolean; /** Collects achievements and spends their stars. */ stars?: boolean; /** Shows relics: a worked out set, or whatever turned up. */ relics?: 'best' | 'any'; /** Buys every upgrade there is in the end. */ all?: boolean; /** Ticks lost between jobs to thinking, looking around and the ledger. */ slow?: number } = { haggles: true }, each?: (s: GameState) => void): { s: GameState; worked: number } {
  const s = newShop(seed), w = s.world!, plan = [...(style.hires ? CREW_PLAN : PLAN), ...(style.far ? ['lamps', 'vault', 'cases', 'bunks', 'abacus', 'coach', 'hall', 'charter'] : [])]
  if (style.follows) plan.splice(6, 0, 'scout')
  plan.splice(3, 0, ...(style.deals ? ['board'] : []), ...(style.hero ? ['champion'] : []))
  let at: Point = START, busy = 0, worked = 0, next: ShopCommand | null = null
  const go = (to: Point, c: ShopCommand, work = 1) => {
    const t = Math.ceil(Math.hypot(to[0] - at[0], to[1] - at[1]) / (PACE * (w.boots ? 1.25 : 1))) + work + (style.slow ?? 0)
    at = to
    busy = s.tick + t
    next = c
    worked += t
  }
  const shelfFor = (item: string) => {
    const same = w.shelves.findIndex((x, i) => takes(w.stands[i], item) && x.some(p => p?.item === item && p.qty < holds(w.stands[i])))
    return same >= 0 ? same : onShelves(s, item) ? -1 : w.shelves.findIndex((_, i) => freeFor(w, i, item))
  }
  const decide = () => {
    if (style.nights === 'hand' && phase(s) === 'open' && w.night.stall) { at = NIGHT_STALL; return go(NIGHT_STALL, { type: 'sellNight' }, 1) }
    if (style.feeds && cellarOpen(s) && w.cellar.eaten < appetite(s) && !atCounter(s)) {
      if (w.hands && byId(w.hands.item).category === w.cellar.craving) return go([-0.3, -7.2], { type: 'feed' }, 3)
      const snack = !w.hands && Object.keys(s.stock).filter(i => inStore(s, i) > 0 && byId(i).category === w.cellar.craving).sort((a, b) => byId(b).basePrice - byId(a).basePrice)[0]
      if (snack) return go(RACK_SPOT, { type: 'takeStore', item: snack }, 2)
    }
    const c = atCounter(s)
    const h = s.haggles[0]
    if (h) {
      const target = Math.round(h.offer * 1.1)
      return go(START, style.accepts || h.patience < 2 || h.offer >= h.clerkPrice ? { type: 'haggleCounter', id: h.id, price: h.offer } : { type: 'haggleCounter', id: h.id, price: target }, 8)
    }
    if (c && !(c.haggles && !style.haggles && !style.accepts)) return go(START, { type: 'serve' }, 2)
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
  /** Buys for the night market in the morning, fills the stall, and stands there itself once it opens or leaves it to the goblin. */
  const market = (keep: number) => {
    const day = dayOf(s.tick), t = w.night.stall, now = phase(s)
    if (now === 'before' && !t && s.gold > nightRent(s) + keep + 60) applyShop(s, { type: 'rentNight' })
    if (now === 'before' && t && s.tick % DAY < 30) for (const c of sought(s, day)) {
      const worth = (id: string) => (nightPrice(s, id) - wholesalePrice(s, id)) * nightTakers(s, id)
      const i = ITEMS.filter(i => i.category === c && sellsToYou(s, i.id)).sort((a, b) => worth(b.id) - worth(a.id))[0]
      const qty = i ? Math.min(10 - spare(s, i.id), freeSpace(s), Math.floor((s.gold - keep) / wholesalePrice(s, i.id))) : 0
      if (qty > 0) applyShop(s, { type: 'order', item: i.id, qty })
    }
    // Put on the stall as it arrives, before the helpers shelve it.
    if (t && now === 'before') for (const c of sought(s, day)) for (const i of ITEMS) if (i.category === c && i.basePrice > 10 && spare(s, i.id) > 0) applyShop(s, { type: 'stockNight', item: i.id, qty: Math.min(spare(s, i.id), 8, Math.max(1, nightRoom(s, t))) })
    if (t && now === 'before' && s.tick % DAY >= 480) applyShop(s, { type: 'fillNight' })
  }
  /** Deals and missions are settled in the ledger, with time stopped. */
  let shopped = 0
  const adventures = () => {
    const keep = dailyBills(s) + 60
    if (style.nights) market(keep)
    if (style.stalls && shopped < dayOf(s.tick) && !w.customers.some(c => c.place >= 0)) {
      shopped = dayOf(s.tick)
      w.rival.stalls.forEach((b, stall) => {
        const qty = Math.min(b.left, freeSpace(s), Math.floor((s.gold - keep) / b.price))
        if (qty > 0 && !ONLY[b.item]) applyShop(s, { type: 'buyStall', stall, qty })
      })
      // There and back, past all three.
      if (w.rival.stalls.length) { at = START; busy = s.tick + 24 }
    }
    if (style.follows && s.upgrades.includes('scout') && !w.rival.follow.length) for (const category of CATEGORIES) applyShop(s, { type: 'setFollow', category, on: true })
    if (style.buyout && rivalOpen(s) && s.campaign.milestone >= 2 && s.gold > buyoutPrice(s) + keep + 300) applyShop(s, { type: 'buyOut' })
    if (style.deals) for (const o of [...s.opportunities]) {
      const d = o.data
      if (d.kind === 'order') {
        const short = d.qty - available(s, d.item) - w.deliveries.reduce((a, x) => a + (x.item === d.item ? x.qty : 0), 0)
        if (available(s, d.item) >= d.qty) applyShop(s, { type: 'fillOrder', id: o.id })
        else if (short > 0 && o.endsAt - s.tick > 110 && s.gold > keep + short * wholesalePrice(s, d.item)) applyShop(s, { type: 'order', item: d.item, qty: short })
      } else if (d.kind === 'lot' && s.gold > d.guide * 1.05 + keep) applyShop(s, { type: 'bidLot', id: o.id, amount: Math.round(d.guide * 1.05) })
      else if (d.kind === 'swing') {
        const qty = d.mode === 'buy' ? Math.min(d.max, freeSpace(s), Math.floor((s.gold - keep) / d.price)) : Math.min(d.max, available(s, d.item))
        if (qty > 0) applyShop(s, { type: 'takeSwing', id: o.id, qty })
      } else if (d.kind === 'appraise' && s.gold > keep + d.price + feeOf(s, d)) {
        if (!d.revealed) applyShop(s, { type: 'appraise', id: o.id })
        else if (marketPrice(s, d.real) > d.price * 1.3) applyShop(s, { type: 'buyFind', id: o.id })
      }
    }
    if (style.hero) for (const c of s.champions) if (c.status === 'ready') {
      for (const kind of Object.keys(SLOTS)) while (c.gear.filter(g => byId(g).category === kind).length < SLOTS[kind]) {
        const best = Object.keys(s.stock).filter(i => byId(i).category === kind && available(s, i) > 0 && gearPower(i) && byId(i).basePrice < [70, 70, 110, 170, 300, 400][s.campaign.milestone]).sort((a, b) => gearPower(b) - gearPower(a))[0]
        if (!best || !applyShop(s, { type: 'equip', champion: c.id, item: best }).ok) break
      }
      for (const m of s.missions) if (m.options && m.chosen === undefined) applyShop(s, { type: 'chooseMission', mission: m.id, option: 0 })
      const b = bestMission(s, c, f => f.expectedValue > 0 && f.cost < s.gold - keep)
      if (b) applyShop(s, { type: 'sendMission', champion: c.id, mission: b.mission.id })
    }
  }
  let tended = 0
  const manage = () => {
    adventures()
    if (tended < dayOf(s.tick)) {
      tended = dayOf(s.tick)
      if (style.stars) spendStars(s)
      if (style.relics) tendCase(s, style.relics, dailyBills(s) + nextPayment(s) + 1500)
    }
    const keep = dailyBills(s) + 20
    const side = style.picks ?? 0
    if (side !== -1) for (const c of openChoices(s)) applyShop(s, { type: 'choose', id: c.pair[side].id })
    const up = ALL_UPGRADES.find(u => u.id === plan.find(id => !s.upgrades.includes(id) && (ALL_UPGRADES.find(x => x.id === id)!.milestone ?? 0) <= s.campaign.milestone))
    const last = !up && style.all ? ALL_UPGRADES.filter(u => !s.upgrades.includes(u.id) && (u.milestone ?? 0) <= s.campaign.milestone && (!u.after || s.upgrades.includes(u.after))).sort((a, b) => a.cost - b.cost)[0] : undefined
    if (last && s.gold > last.cost + keep + 400) applyShop(s, { type: 'upgrade', id: last.id })
    if (up && s.gold > up.cost + keep + 120) applyShop(s, { type: 'upgrade', id: up.id })
    if (style.far && !s.campaign.milestone && s.upgrades.length >= 8 && s.gold > nextPayment(s) + keep + 100) applyShop(s, { type: 'payDebt', amount: nextPayment(s) })
    if (!up || s.gold > 900) { const due = nextPayment(s); if (due && s.gold > due + 400) applyShop(s, { type: 'payDebt', amount: due }) }
    for (const h of w.helpers) {
      for (const t of openTalents(h)) applyShop(s, { type: 'talent', helper: h.id, id: t.pair[Math.max(0, side)].id })
      if (h.soul.ask) applyShop(s, { type: 'answer', helper: h.id, yes: h.soul.ask.id === 'raise' ? h.soul.mood < 50 : (WISHES[h.soul.ask.id].cost?.(h.soul.ask) ?? 0) * 10 < s.gold - keep })
    }
    if (style.hires && w.candidates.length && w.helpers.length < w.slots && s.gold > HIRE_FEE + keep + 100) {
      applyShop(s, { type: 'hire', id: w.candidates[0].id })
      const n = w.helpers.length
      applyShop(s, { type: 'setJob', helper: w.helpers[n - 1].id, job: n % 2 || !s.upgrades.includes('training') ? 'carry' : 'counter' })
    }
    if (style.stands && s.gold > 900 + keep) {
      const small = w.shelves.findIndex(x => x.length < 9)
      if (w.shelves.length > 2 && w.stands[1].kind === 'plain') applyShop(s, { type: 'refit', shelf: 1, kind: 'arms' })
      else if (w.shelves.length > 3 && w.stands[2].kind === 'plain') applyShop(s, { type: 'refit', shelf: 2, kind: 'potions' })
      else if (w.shelves.length > 2 && small >= 0) applyShop(s, { type: 'widen', shelf: small })
    }
    const slots = w.shelves.flat().length
    const goods = style.far && w.suppliers > 1 ? rich(s, slots) : ['bread', 'salve', 'dagger', 'herbs', 'cap', 'cheese', 'healing', 'twine', 'iron_sword', 'buckler', 'honey', 'antidote', 'leather', 'boots', 'gloves', 'trail_rations', 'iron', 'short_bow', 'mace', 'leather_vest', 'silver_ring', 'spiced_wine', 'silk', 'war_axe'].filter(i => sellsToYou(s, i)).slice(0, slots)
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

if (process.argv[1]?.endsWith('solo.ts')) {
  const [only, part] = process.argv.slice(2)
  if (only === 'far') {
    for (let i = 0; i < 4; i++) {
      const when: number[] = []
      const { s, worked } = solo(500 + i + Number(part ?? 0) * 4, 130, { haggles: true, slow: 5, hires: true, feeds: true, deals: true, hero: true, far: true }, x => { while (when.length < x.campaign.milestone) when.push(dayOf(x.tick)) })
      const net = netByDay(s)
      console.log('milestones', when.join(' '), '| net a day at', [10, 20, 30, 45, 60, 80, 100, 125].map(d => `${d}:${Math.round(net.slice(d - 5, d + 1).reduce((a, x) => a + x.net, 0) / 6)}`).join(' '), '| visitors', s.lastStats.visitors, 'sales', s.lastStats.sales, 'none', s.lastStats.noStock, 'dear', s.lastStats.tooDear, 'left', s.lastStats.leftQueue, s.upgrades.length, 'busy', Math.round(100 * worked / s.tick))
    }
    process.exit()
  }
  const kinds = { plain: {}, feeds: { feeds: true }, deals: { deals: true }, hero: { hero: true }, all: { feeds: true, deals: true, hero: true }, crew: { hires: true }, crewall: { hires: true, feeds: true, deals: true, hero: true } }
  for (const [name, style] of Object.entries(kinds)) if (!only || only === name) for (const days of [8, 25]) {
    const games = Array.from({ length: 20 }, (_, i) => solo(300 + i, days, { haggles: true, slow: 3, ...style }))
    const net = games.map(g => netByDay(g.s).reduce((a, d) => a + d.net, 0)).sort((a, b) => a - b), last = games.map(g => netByDay(g.s).slice(-6, -1).reduce((a, d) => a + d.net, 0) / 5).sort((a, b) => a - b)
    const sum = (kind: string[]) => Math.round(games.reduce((a, g) => a + [...g.s.ledger, ...g.s.totals].filter((e: any) => kind.includes(e.kind ?? e.cause.kind)).reduce((x, e) => x + e.amount, 0), 0) / 20)
    console.log(name.padEnd(8), `day ${days}`.padEnd(7), 'earned', String(Math.round(net[10])).padStart(6), `(${Math.round(net[2])} to ${Math.round(net[17])})`.padEnd(16), 'a day lately', Math.round(last[10]), 'fed', games[0].s.world!.cellar.history.length, 'missions', games.map(g => g.s.missionReports.length).join(' ').slice(0, 20), 'wins', Math.round(100 * games.reduce((a, g) => a + g.s.missionReports.filter(r => r.success).length, 0) / Math.max(1, games.reduce((a, g) => a + g.s.missionReports.length, 0))) + '%', 'orders', sum(['order']), 'swing', sum(['swing']), 'bankrupt', games.filter(g => g.s.campaign.mode === 'bankrupt').length)
  }
}
