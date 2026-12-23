import { byId, type Category, ITEMS } from '../sim/catalog'
import { nextPayment, UPGRADES } from '../sim/campaign'
import { type Champion, forecast, gearPower, SLOTS } from '../sim/champion'
import { dailyBills } from '../sim/costs'
import type { Haggle } from '../sim/haggle'
import { marketPrice, wholesalePrice } from '../sim/market'
import { supplied } from '../sim/rules'
import { DAY } from '../sim/state'
import { available, avgCost, space } from '../sim/stock'
import type { Command, GameState } from '../sim/types'

// Bots read only what the player can see: never maxPrice, rival bids or a find's true identity.
export type BotName = 'idle' | 'careful' | 'greedy' | 'neverHaggles' | 'missionFocused'
export type Bot = (s: GameState) => Command[]

const DEMAND: Record<Category, number> = { food: 0.27, materials: 0.16, potions: 0.2, weapons: 0.14, armor: 0.13, curios: 0.1 }

/** Once a day: stock rules, clerks, upgrades and debt. Shared by every bot. */
function manage(s: GameState): Command[] {
  const out: Command[] = []
  const goods = ITEMS.filter(i => supplied(s, i.id))
  const weight = goods.map(i => DEMAND[i.category] * i.basePrice ** -0.5)
  const total = weight.reduce((a, b) => a + b, 0)
  goods.forEach((i, n) => out.push({ type: 'setRestock', item: i.id, target: Math.max(1, Math.round((weight[n] / total) * s.shop.capacity * 0.6)), maxPrice: Math.ceil(i.basePrice * 0.78) }))

  const keep = dailyBills(s) * 2 + 150
  let gold = s.gold - keep
  const best = [...s.candidates].sort((a, b) => b.skill - a.skill)[0]
  const worst = [...s.clerks].sort((a, b) => a.skill - b.skill)[0]
  if (best && s.clerks.length < s.shop.clerkSlots && s.lastStats.leftQueue > 1) out.push({ type: 'hireClerk', candidateId: best.id })
  else if (best && best.skill > worst.skill + 0.25 && s.clerks.length > 1) out.push({ type: 'fireClerk', clerkId: worst.id }, { type: 'hireClerk', candidateId: best.id })

  const open = UPGRADES.filter(u => !s.upgrades.includes(u.id) && u.milestone <= s.campaign.milestone && (!u.after || s.upgrades.includes(u.after)) && u.id !== 'workshop')
    .sort((a, b) => a.cost - b.cost)[0]
  if (open && open.cost < gold) { out.push({ type: 'buyUpgrade', id: open.id }); gold -= open.cost }
  const due = nextPayment(s)
  if (due > 0 && due < gold && (!open || due < open.cost * 4)) out.push({ type: 'payDebt', amount: due })
  return out
}

const LIMIT: Record<string, { ask: number; first: 'counter' | 'quality' | 'bundle' }> = {
  'Keeps glancing at the door': { ask: 1.2, first: 'counter' }, 'Their caravan leaves within the hour': { ask: 1.2, first: 'counter' },
  'Wears their guild badge high': { ask: 1.15, first: 'quality' }, 'Mentions their famous patron twice': { ask: 1.15, first: 'quality' },
  'Counts their coins before speaking': { ask: 1.0, first: 'bundle' }, 'Asks what else is on sale': { ask: 1.0, first: 'bundle' },
  'Asks how business is going': { ask: 1.08, first: 'counter' }, 'Remembers your name': { ask: 1.08, first: 'counter' },
}

function haggle(s: GameState, h: Haggle, push: number): Command | null {
  const read = LIMIT[h.clue]
  const market = marketPrice(s, h.item)
  if (h.side === 'buy') {
    if (space(s) < 1 || h.offer > s.gold) return null
    const bid = Math.round(market * (1.62 - read.ask * 0.85) * (2 - push))
    if (h.patience >= 2 && read.first === 'quality' && !h.reply.startsWith('A fair')) return { type: 'haggleQuality', id: h.id }
    const price = Math.min(h.offer, Math.max(1, bid))
    return price > market * 0.92 ? { type: 'haggleRefuse', id: h.id } : { type: 'haggleCounter', id: h.id, price }
  }
  if (h.patience >= 2 && read.first === 'bundle' && !h.bundle) {
    const extra = ITEMS.filter(i => available(s, i.id) > 0 && marketPrice(s, i.id) <= market && i.id !== h.item && marketPrice(s, i.id) > avgCost(s, i.id) * 1.2)
      .sort((a, b) => b.basePrice - a.basePrice)[0]
    if (extra) return { type: 'haggleBundle', id: h.id, item: extra.id }
  }
  if (h.patience >= 2 && read.first === 'quality' && !h.reply.startsWith('A fair')) return { type: 'haggleQuality', id: h.id }
  // With one move left, another counter risks losing the sale. Hurried customers often start there, and have room to give.
  if (h.patience < 2 && read.first !== 'counter') return { type: 'haggleCounter', id: h.id, price: h.offer }
  const total = market + (h.bundle ? marketPrice(s, h.bundle) : 0)
  return { type: 'haggleCounter', id: h.id, price: Math.max(h.offer, Math.round(total * read.ask * push * (h.patience < 2 ? 0.95 : 1))) }
}

function equipBest(s: GameState, c: Champion, limit: number): Command[] {
  const out: Command[] = []
  for (const [category, slots] of Object.entries(SLOTS)) {
    const worn = c.gear.filter(g => byId(g).category === category).sort((a, b) => gearPower(a) - gearPower(b))
    const better = ITEMS.filter(i => i.category === category && available(s, i.id) > 0 && i.basePrice <= limit).sort((a, b) => gearPower(b.id) - gearPower(a.id))
    let free = slots - worn.length
    for (const i of better) {
      if (free > 0) { out.push({ type: 'equip', champion: c.id, item: i.id }); free-- }
      else if (worn[0] && gearPower(i.id) > gearPower(worn[0])) out.push({ type: 'unequip', champion: c.id, item: worn.shift()! }, { type: 'equip', champion: c.id, item: i.id })
      else break
    }
  }
  return out
}

function champions(s: GameState, limit: number): Command[] {
  const out: Command[] = []
  for (const c of s.champions) {
    if (c.status !== 'ready') continue
    const gear = equipBest(s, c, limit)
    if (gear.length) return gear
    for (const m of s.missions) {
      if (!m.options || m.chosen !== undefined) continue
      const safest = m.options.reduce((a, o, i) => (o.risk < m.options![a].risk ? i : a), 0)
      return [{ type: 'chooseMission', mission: m.id, option: safest }]
    }
    const best = s.missions.filter(m => !m.options || m.chosen !== undefined).map(m => ({ m, f: forecast(s, c.id, m.id)! }))
      .filter(x => x.f.expectedValue > 0 && x.m.cost < s.gold - dailyBills(s)).sort((a, b) => b.f.expectedValue / (b.f.days + 0.4) - a.f.expectedValue / (a.f.days + 0.4))[0]
    if (best) return [{ type: 'sendMission', champion: c.id, mission: best.m.id }]
  }
  return out
}

interface Style { haggles: boolean; deals: boolean; push: number; gearLimit: number; gamble: boolean }
function act(s: GameState, style: Style): Command[] {
  const out = champions(s, style.gearLimit * (1 + s.campaign.milestone))
  const spare = s.gold - (style.gamble ? 0 : dailyBills(s))
  for (const o of s.opportunities) {
    const d = o.data
    if (d.kind === 'haggle' && style.haggles) {
      const h = s.haggles.find(x => x.id === d.haggleId)
      const c = h && haggle(s, h, style.push)
      if (c) out.push(c)
    }
    if (!style.deals) continue
    if (d.kind === 'lot') {
      const bid = Math.round(d.guide * (style.gamble ? 1.15 : d.tries > 1 ? 1 : 1.12))
      if (bid < spare && d.contents.reduce((a, l) => a + l.qty, 0) <= space(s)) out.push({ type: 'bidLot', id: o.id, amount: bid })
    } else if (d.kind === 'order') {
      const missing = d.qty - available(s, d.item)
      if (missing <= 0) out.push({ type: 'fillOrder', id: o.id })
      else if (missing <= space(s) && missing * wholesalePrice(s, d.item) < spare && d.reward > d.qty * wholesalePrice(s, d.item) * 1.1) out.push({ type: 'buyStock', item: d.item, qty: missing }, { type: 'fillOrder', id: o.id })
    } else if (d.kind === 'swing') {
      const most = d.mode === 'buy' ? Math.min(d.max, space(s), Math.floor(Math.max(0, spare) / d.price)) : d.max
      if (most < 1) continue
      const missing = most - available(s, d.item)
      if (d.mode === 'sell' && missing > 0) {
        if (missing > space(s) || missing * wholesalePrice(s, d.item) >= spare) continue
        out.push({ type: 'buyStock', item: d.item, qty: missing })
      }
      out.push({ type: 'takeSwing', id: o.id, qty: most })
    } else if (d.kind === 'appraise' && d.price + d.fee < spare && space(s) > 0) {
      if (style.gamble) out.push({ type: 'buyFind', id: o.id })
      else if (!d.revealed) out.push({ type: 'appraise', id: o.id })
      else if (o.low > 0) out.push({ type: 'buyFind', id: o.id })
    }
  }
  return out
}

const bot = (style: Style | null): Bot => s => [...(s.tick % DAY === 10 ? manage(s) : []), ...(style ? act(s, style) : [])]

export const BOTS: Record<BotName, Bot> = {
  idle: bot(null),
  careful: bot({ haggles: true, deals: true, push: 1, gearLimit: 90, gamble: false }),
  greedy: bot({ haggles: true, deals: true, push: 1.1, gearLimit: 200, gamble: true }),
  neverHaggles: bot({ haggles: false, deals: true, push: 1, gearLimit: 90, gamble: false }),
  missionFocused: bot({ haggles: false, deals: false, push: 1, gearLimit: 400, gamble: false }),
}
