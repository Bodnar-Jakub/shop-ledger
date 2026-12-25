import { perk } from './stars'
import { reach } from './trials'
import { byId, ITEMS } from './catalog'
import { sell } from './customers'
import { startHaggle } from './haggle'
import { post } from './ledger'
import { log } from './log'
import { marketPrice, recordTrade, wholesalePrice } from './market'
import { between, pick, rand, randInt } from './rng'
import { MAX_PRICE, supplied } from './rules'
import { clamp, nextId } from './state'
import { available } from './stock'
import { TUNE } from './tuning'
import { fail, type GameState, OK, type Result } from './types'
import { wholeNumber } from './validate'
import { keptBack } from './helpers'
import { sellsToYou } from './shop'
import { settle } from './world'
import { freeSpace, send } from './yard'

export type OpportunityKind = 'haggle' | 'lot' | 'order' | 'swing' | 'appraise' | 'champion'
export interface LotLine { item: string; qty: number; known: boolean }
export type OpportunityData =
  | { kind: 'haggle'; haggleId: string }
  | { kind: 'lot'; contents: LotLine[]; guide: number; rival: number; tries: number }
  | { kind: 'order'; customer: string; item: string; qty: number; reward: number }
  | { kind: 'swing'; mode: 'buy' | 'sell'; item: string; price: number; max: number }
  | { kind: 'appraise'; item: string; real: string; price: number; fee: number; revealed: boolean }
  | { kind: 'champion'; champion: string; mission: string }
export interface Opportunity { id: string; kind: OpportunityKind; title: string; low: number; high: number; endsAt: number; data: OpportunityData; /** Share of the deal pool it used, refunded if ignored. */ pool: number }
export type OpportunityCommand =
  | { type: 'bidLot'; id: string; amount: number }
  | { type: 'fillOrder'; id: string }
  | { type: 'takeSwing'; id: string; qty: number }
  | { type: 'appraise'; id: string }
  | { type: 'buyFind'; id: string }

export const MAX_OPEN = 7
const LOT_SOURCES = ['a ruined chapel', 'a bankrupt caravan', 'an old armory', 'a wizard\'s attic', 'a flooded cellar', 'a retired adventurer', 'a smugglers\' cache', 'a border fort']
const FINDS = ['silver_ring', 'music_box', 'carved_idol', 'spyglass', 'star_chart', 'jade_mask', 'old_map']

/** Bigger shops attract bigger deals. */
export const scale = (s: GameState) => s.world ? 1 + s.world.suppliers * 0.35 + s.world.fame * 0.4 + s.campaign.milestone * 0.15 + s.contacts * 0.06 : 1 + (s.shop.capacity - 140) / 450 + (s.shop.shops - 1) * 0.4 + s.contacts * 0.06

/**
 * Full-size deals arrive at a steady rate (the pool). Between them come small side deals,
 * and after a few of those in one day only scraps, so pausing to click cannot farm profit.
 */
const appetite = (s: GameState) => (s.dealPool > 0 ? 1 : s.sideDeals < 8 ? 0.18 : 0.04)
const size = (s: GameState) => scale(s) * appetite(s) * TUNE.dealSize * (s.world ? TUNE.shopDeals[s.campaign.milestone] : 1)

type Draft = Pick<Opportunity, 'title' | 'low' | 'high' | 'data'> & { ticks: number }
const goods = (s: GameState) => ITEMS.filter(i => (s.world ? sellsToYou(s, i.id) : supplied(s, i.id)))
const plain = (n: number, name: string) => `${n} x ${name}`

function lot(s: GameState): Draft {
  const budget = Math.max(12, between(s, 90, 190) * size(s))
  const pool = ITEMS.filter(i => i.basePrice <= budget * 0.6 && i.category !== 'food' && !i.shelfLife)
  const contents: LotLine[] = []
  let value = 0
  while (value < budget && contents.length < Math.min(6, pool.length)) {
    const i = pick(s, pool)
    if (contents.some(c => c.item === i.id)) continue
    const qty = clamp(Math.floor((budget * between(s, 0.2, 0.5)) / i.basePrice), 1, 12)
    contents.push({ item: i.id, qty, known: rand(s) < 0.55 })
    value += marketPrice(s, i.id) * qty
  }
  if (!contents.some(c => c.known)) contents[0].known = true
  // The guide reflects what the seller thinks it is worth, which is often wrong.
  const guide = Math.max(5, Math.round(value * between(s, 0.5, 0.92)))
  const seen = contents.filter(c => c.known).reduce((a, c) => a + c.qty * marketPrice(s, c.item), 0)
  const hidden = contents.filter(c => !c.known).length
  return {
    title: `Lot from ${pick(s, LOT_SOURCES)}`,
    low: Math.round(Math.max(seen - guide, guide * 0.05)), high: Math.round(Math.max(seen - guide, 0) + guide * (hidden ? 0.95 : 0.1) + 2),
    data: { kind: 'lot', contents, guide, rival: Math.round(guide * between(s, 0.8, 1.12)), tries: 2 }, ticks: randInt(s, 220, 420),
  }
}

function order(s: GameState): Draft {
  const i = pick(s, goods(s).filter(g => g.basePrice >= 14 * appetite(s) && g.category !== 'curios'))
  const qty = clamp(Math.round((between(s, 110, 230) * size(s)) / i.basePrice), 1, 24)
  const cost = wholesalePrice(s, i.id) * qty
  const reward = Math.round(marketPrice(s, i.id) * qty * between(s, 0.98, 1.2))
  const customer = pick(s, ['The garrison', 'The healers', 'A ship captain', 'The temple', 'A caravan master', 'The miners', 'A traveling circus', 'The harbor inn'])
  return {
    title: `${customer} needs ${plain(qty, i.name)}`, low: Math.round((reward - cost) * 0.8), high: Math.round((reward - cost) * 1.15) + 1,
    data: { kind: 'order', customer, item: i.id, qty, reward }, ticks: randInt(s, 500, 1100),
  }
}

function swing(s: GameState): Draft {
  const i = pick(s, goods(s).filter(g => g.basePrice >= 9 * appetite(s) && g.basePrice <= Math.max(6, 200 * size(s))))
  const mode = rand(s) < 0.5 ? 'buy' : 'sell'
  const max = clamp(Math.round((between(s, 90, 190) * size(s)) / i.basePrice), 1, 30)
  const market = marketPrice(s, i.id)
  const price = Math.max(1, Math.round(mode === 'buy' ? market * between(s, 0.36, 0.5) : market * between(s, 1.0, 1.25)))
  const profit = (mode === 'buy' ? market - price : price - wholesalePrice(s, i.id)) * max
  return {
    title: mode === 'buy' ? `Shipment going cheap: ${i.name}` : `Shortage: ${i.name} wanted`,
    low: Math.round(profit * 0.7), high: Math.round(profit * 1.05) + 1, data: { kind: 'swing', mode, item: i.id, price, max }, ticks: randInt(s, 170, 360),
  }
}

function appraise(s: GameState): Draft {
  const choices = FINDS.filter(f => byId(f).basePrice <= 90 + 90 * scale(s))
  const item = pick(s, choices)
  const market = marketPrice(s, item)
  const r = rand(s)
  const better = ITEMS.filter(i => i.category === 'curios' && i.basePrice > byId(item).basePrice * 1.5 && i.basePrice < byId(item).basePrice * 3.2)
  const real = r < 0.25 ? 'lucky_coin' : r > 0.8 && better.length ? pick(s, better).id : item
  const price = Math.max(4, Math.round(market * between(s, 0.5, 0.68)))
  return {
    title: `Unproven find: ${byId(item).name}`, low: Math.round(5 - price), high: Math.round(market * 2.6 - price),
    data: { kind: 'appraise', item, real, price, fee: Math.max(2, Math.round(market * 0.08)), revealed: false }, ticks: randInt(s, 260, 460),
  }
}

function haggle(s: GameState): Draft | null {
  const options = ITEMS.filter(i => i.basePrice >= 20 && available(s, i.id) > 0).sort((a, b) => b.basePrice - a.basePrice)
  const canBuy = goods(s).filter(i => i.basePrice >= 40)
  const selling = options.length > 0 && rand(s) < 0.75
  const h = startHaggle(s, selling ? pick(s, options.slice(0, 5)).id : pick(s, canBuy).id, selling ? 'sell' : 'buy')
  if (!h) return null
  const market = marketPrice(s, h.item)
  const base = selling ? h.offer - wholesalePrice(s, h.item) : market - h.offer
  return {
    title: selling ? `${h.customer} wants: ${byId(h.item).name}` : `${h.customer} offers: ${byId(h.item).name}`,
    low: Math.round(base - market * 0.04), high: Math.round(base + market * (selling ? 0.4 : 0.3)),
    data: { kind: 'haggle', haggleId: h.id }, ticks: h.endsAt - s.tick,
  }
}

export function spawn(s: GameState, kind: Exclude<OpportunityKind, 'champion'>): Opportunity | null {
  const d = { haggle, lot, order, swing, appraise }[kind](s)
  if (!d) return null
  const o: Opportunity = { id: nextId(s, 'o'), kind, title: d.title, low: d.low, high: d.high, endsAt: s.tick + d.ticks, data: d.data, pool: s.dealPool > 0 ? 1 : 0 }
  s.opportunities.push(o)
  if (o.pool) s.dealPool--
  else s.sideDeals++
  return o
}

const MIX: [Exclude<OpportunityKind, 'champion'>, number][] = [['haggle', 0.28], ['lot', 0.2], ['order', 0.21], ['swing', 0.19], ['appraise', 0.12]]
export function spawnAny(s: GameState): void {
  let r = rand(s)
  // One-off customers and finds only turn up when there is appetite for them.
  if (s.dealPool > 0) for (const [kind, weight] of MIX) if ((r -= weight) < 0) { if (spawn(s, kind)) return; break }
  spawn(s, 'swing')
}

/** Drops finished ones, then refills at once so there is always something to do. */
export function refresh(s: GameState): void {
  for (const o of s.opportunities) if (o.endsAt <= s.tick && o.kind !== 'haggle') s.dealPool += o.pool // clerks finish ignored haggles
  s.opportunities = s.opportunities.filter(o => o.endsAt > s.tick && (o.data.kind !== 'haggle' || s.haggles.some(h => h.id === (o.data as { haggleId: string }).haggleId)))
  while (!s.world && s.opportunities.length < 2) spawnAny(s)
}

const BOARD_MIX: [Exclude<OpportunityKind, 'champion' | 'haggle'>, number][] = [['order', 0.36], ['lot', 0.24], ['swing', 0.24], ['appraise', 0.16]]
export const RUNNER_CUT = 0.1
/** The 3D shop: nothing until there is a notice board, then a few deals a day. */
export function tickDeals(s: GameState): void {
  if (!s.upgrades.includes('board')) return
  s.opportunities = s.opportunities.filter(o => o.endsAt > s.tick)
  s.dealPool = Math.min(2, s.dealPool + 1 / 230)
  if (s.dealPool >= 1 && s.opportunities.length < 5 && rand(s) < 1 / 50) {
    let r = rand(s)
    spawn(s, BOARD_MIX.find(([, weight]) => (r -= weight) < 0)?.[0] ?? 'order')
  }
  if (s.tick % 20 !== 0 || !s.world!.autoOrders || !s.upgrades.includes('runner')) return
  for (const o of [...s.opportunities]) {
    if (o.data.kind !== 'order') continue
    if (keptBack(s, o.data.item)) continue
    // Nothing is taken out of your hands, and finely made pieces are yours to sell.
    const { item } = o.data, held = [s.world!.hands, s.world!.second].reduce((a, p) => a + (p?.item === item ? p.qty : 0), 0), fine = s.world!.fine[o.data.item]?.length ?? 0
    if (available(s, o.data.item) - held - fine < o.data.qty) continue
    o.data.reward = Math.round(o.data.reward * (1 - RUNNER_CUT))
    applyOpportunity(s, { type: 'fillOrder', id: o.id })
  }
}

export function tickOpportunities(s: GameState): void {
  s.dealPool = Math.min(2, s.dealPool + TUNE.dealRegen)
  refresh(s)
  if (s.dealPool > 0 && s.opportunities.length < MAX_OPEN - 1 && rand(s) < 1 / 75) spawnAny(s)
}

/** What checking a find costs you. */
export const feeOf = (s: GameState, d: { fee: number }) => Math.max(1, Math.round(d.fee * (1 - perk(s.world, 'eye'))))

const remove = (s: GameState, o: Opportunity) => { s.opportunities = s.opportunities.filter(x => x !== o); refresh(s) }

export function applyOpportunity(s: GameState, c: OpportunityCommand): Result {
  const o = s.opportunities.find(x => x.id === c.id && x.endsAt > s.tick)
  if (!o) return fail('That opportunity has ended.')
  const d = o.data
  const wrong = fail('That action does not fit this opportunity.')
  switch (c.type) {
    case 'bidLot': {
      if (d.kind !== 'lot') return wrong
      const amount = wholeNumber(c.amount, 1, MAX_PRICE)
      if (amount === null) return fail('Bid must be a whole number of 1 or more.')
      if (amount > s.gold) return fail('Not enough gold.')
      const count = d.contents.reduce((a, l) => a + l.qty, 0)
      if (count > freeSpace(s)) return fail(`This lot needs ${count} spaces. You have ${freeSpace(s)}.`)
      if (amount < d.rival) {
        d.tries--
        if (d.tries > 0) log(s, 'info', `Bid of ${amount} was too low. One more try.`)
        else { log(s, 'bad', `Outbid on ${o.title.toLowerCase()}`); remove(s, o) }
        return OK
      }
      const value = d.contents.reduce((a, l) => a + l.qty * marketPrice(s, l.item), 0)
      post(s, -amount, { kind: 'lot', ref: o.id, qty: count, note: o.title })
      for (const l of d.contents) send(s, l.item, l.qty, (amount * marketPrice(s, l.item)) / value)
      log(s, value >= amount ? 'good' : 'bad', `Won ${o.title.toLowerCase()}: ${d.contents.map(l => plain(l.qty, byId(l.item).name)).join(', ')}`, -amount)
      remove(s, o)
      return OK
    }
    case 'fillOrder': {
      if (d.kind !== 'order') return wrong
      if (available(s, d.item) < d.qty) return fail(`You have ${available(s, d.item)} of ${d.qty} ${byId(d.item).name}.`)
      sell(s, d.item, d.qty, d.reward, { kind: 'order', ref: o.id, note: o.title })
      if (s.world) settle(s, d.item)
      s.reputation = clamp(s.reputation + 0.6, 0, 100)
      log(s, 'good', `Order filled: ${plain(d.qty, byId(d.item).name)}`, d.reward)
      remove(s, o)
      return OK
    }
    case 'takeSwing': {
      if (d.kind !== 'swing') return wrong
      const qty = wholeNumber(c.qty, 1, d.max)
      if (qty === null) return fail(`Quantity must be a whole number from 1 to ${d.max}.`)
      const total = qty * d.price
      if (d.mode === 'buy') {
        if (total > s.gold) return fail('Not enough gold.')
        if (qty > freeSpace(s)) return fail(`Only ${freeSpace(s)} spaces left in storage.`)
        post(s, -total, { kind: 'swingBuy', item: d.item, qty, ref: o.id, note: o.title })
        send(s, d.item, qty, d.price)
        recordTrade(s, d.item, -qty)
        log(s, 'good', `Bought ${plain(qty, byId(d.item).name)} cheaply`, -total)
      } else {
        if (available(s, d.item) < qty) return fail(`You have only ${available(s, d.item)} ${byId(d.item).name}.`)
        sell(s, d.item, qty, total, { kind: 'swing', ref: o.id, note: o.title })
        if (s.world) settle(s, d.item)
        log(s, 'good', `Sold ${plain(qty, byId(d.item).name)} into a shortage`, total)
      }
      d.max -= qty
      if (d.max <= 0) remove(s, o)
      return OK
    }
    case 'appraise': {
      if (d.kind !== 'appraise') return wrong
      if (d.revealed) return fail('You already appraised this.')
      const fee = feeOf(s, d)
      if (fee > s.gold) return fail('Not enough gold.')
      post(s, -fee, { kind: 'appraisal', ref: o.id, note: `Appraised ${byId(d.item).name}` })
      d.revealed = true
      o.low = o.high = marketPrice(s, d.real) - d.price
      log(s, 'info', d.real === d.item ? `The ${byId(d.item).name} is genuine` : d.real === 'lucky_coin' ? `The ${byId(d.item).name} is a fake` : `The ${byId(d.item).name} is really: ${byId(d.real).name}`, -fee)
      return OK
    }
    case 'buyFind': {
      if (d.kind !== 'appraise') return wrong
      if (d.price > s.gold) return fail('Not enough gold.')
      if (freeSpace(s) < 1) return fail('No space left in storage.')
      post(s, -d.price, { kind: 'find', item: d.real, qty: 1, ref: o.id, note: o.title })
      send(s, d.real, 1, d.price)
      if (!d.revealed && d.real === 'lucky_coin' && d.item !== d.real) reach(s, 'dud')
      log(s, d.real === 'lucky_coin' ? 'bad' : 'good', d.real === d.item ? `Bought a genuine ${byId(d.item).name}` : `The ${byId(d.item).name} turned out to be: ${byId(d.real).name}`, -d.price)
      remove(s, o)
      return OK
    }
  }
}
