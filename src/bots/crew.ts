import { byId, ITEMS } from '../sim/catalog'
import { BODY, type Body, type Helper } from '../sim/helpers'
import { applyShop, atCounter, newShop, sellsToYou, type ShopCommand, tickShop } from '../sim/shop'
import { DAY } from '../sim/state'
import { stockValue } from '../sim/stock'
import type { GameState } from '../sim/types'
import { helperStats } from '../sim/helpers'

export type Plan = { kind: Helper['kind']; job: Helper['job']; body?: Body }[]
export const g = (job: Helper['job']) => ({ kind: 'goblin' as const, job })
export const o = (body: Body) => ({ kind: 'golem' as const, job: BODY[body].job, body })
const SIZES = { small: ['nook', 'training', 'orderbook', 'shelf2', 'supplier1', 'beds'], big: ['nook', 'training', 'orderbook', 'shelf2', 'supplier1', 'beds', 'sign1', 'rack', 'shelf3', 'supplier2', 'sign2', 'shelf4', 'crier', 'workshop', 'golems', 'tools', 'loft'] }

/** Runs a shop of a given size with nobody but its helpers, and returns the profit per day. */
export function crew(seed: number, size: keyof typeof SIZES, plan: Plan, days = 12, craft = false, hands = false): { s: GameState; perDay: number } {
  const s = newShop(seed), send = (c: ShopCommand) => { const r = applyShop(s, c); if (!r.ok) throw new Error(`${JSON.stringify(c)}: ${r.error}`) }
  s.gold = 100_000
  for (const id of [...SIZES[size], ...(size === 'small' && plan.some(p => p.kind === 'golem') ? ['workshop', 'golems'] : []), ...(plan.filter(p => p.kind === 'golem').length > 1 ? ['plinth2'] : [])]) send({ type: 'upgrade', id })
  s.world!.slots = 9
  for (const p of plan) {
    if (p.kind === 'golem') send({ type: 'buildGolem', body: p.body! })
    else { if (!s.world!.candidates.length) { s.world!.candidates.push(structuredClone(s.world!.helpers.find(h => h.kind === 'goblin')!)); s.world!.candidates[0].id = `extra${s.nextId++}` } send({ type: 'hire', id: s.world!.candidates[0].id }) }
    send({ type: 'setJob', helper: s.world!.helpers.at(-1)!.id, job: p.job })
  }
  const goods = ['bread', 'salve', 'dagger', 'herbs', 'cap', 'cheese', 'healing', 'twine', 'iron_sword', 'buckler', 'honey', 'antidote', 'leather', 'boots', 'gloves', 'trail_rations', 'iron', 'short_bow', 'leather_vest', 'spiced_wine', 'silk', 'war_axe', 'mace', 'glass'].filter(i => sellsToYou(s, i)).slice(0, s.world!.shelves.length * 6)
  for (const i of ITEMS.filter(x => goods.includes(x.id))) send({ type: 'setRestock', item: i.id, target: i.basePrice < 16 ? 12 : i.basePrice < 40 ? 7 : 3, maxPrice: Math.ceil(i.basePrice * 0.8) })
  if (plan.some(p => p.kind === 'golem')) send({ type: 'setRestock', item: 'coal', target: 6, maxPrice: 9 })
  if (craft) { for (const [item, target] of [['iron_sword', 4], ['buckler', 4], ['leather_vest', 4], ['healing', 8], ['antidote', 6]] as const) { send({ type: 'setCraft', item, target }); delete s.rules.restock[item] } for (const m of ['iron', 'leather', 'oak', 'herbs', 'glass', 'twine']) send({ type: 'setRestock', item: m, target: 16, maxPrice: Math.ceil(byId(m).basePrice * 0.8) }) }
  for (let i = 0; i < 2 * DAY; i++) tickShop(s)
  const worth = () => s.gold + stockValue(s), from = worth()
  for (let i = 0; i < days * DAY; i++) {
    tickShop(s)
    if (hands) {
      const h = s.haggles[0], c = atCounter(s)
      // Haggling takes about ten seconds, crafting with the walk about forty.
      if (h && s.tick % 5 === 0) applyShop(s, { type: 'haggleCounter', id: h.id, price: h.patience < 2 || h.offer >= h.clerkPrice ? h.offer : Math.round(h.offer * 1.1) })
      else if (c?.haggles && !c.haggle) applyShop(s, { type: 'serve' })
      if (s.tick % 60 === 0) for (const item of ['iron_sword', 'healing', 'antidote', 'buckler', 'leather_vest']) if ((s.stock[item]?.qty ?? 0) < 9 && applyShop(s, { type: 'craft', item, skill: 0.7 }).ok) break
    }
    // The player still drops by to mend what nobody else does.
    if (s.tick % 200 === 0 && !plan.some(p => p.job === 'repair')) for (const h of s.world!.helpers) if (h.wear > 60) applyShop(s, { type: 'mend', helper: h.id, skill: 0.6 })
  }
  return { s, perDay: (worth() - from) / days }
}
export const typical = (size: keyof typeof SIZES, plan: Plan, seeds = 10, craft = false, hands = false) => {
  const runs = Array.from({ length: seeds }, (_, i) => crew(700 + i, size, plan, 12, craft, hands)), all = runs.map(r => r.perDay).sort((a, b) => a - b)
  return { perDay: Math.round(all[Math.floor(seeds / 2)]), runs }
}

if (process.argv[1]?.endsWith('crew.ts')) {
  const show = (size: 'small' | 'big', name: string, plan: Plan, craft = false, hands = false) => {
    const { perDay, runs } = typical(size, plan, 10, craft, hands), l = runs[0].s.lastStats
    console.log(size.padEnd(6), name.padEnd(34), String(perDay).padStart(5), 'a day | visitors', l.visitors, 'sales', l.sales, 'none', l.noStock, 'dear', l.tooDear, 'left', l.leftQueue, '|', runs[0].s.world!.helpers.map(h => { const x = helperStats(runs[0].s, h); return `${h.kind[2]}:${h.job} ${Math.round(x.jobs)}j ${Math.round(x.worth)}/${Math.round(x.cost)}` }).join(', '))
  }
  show('small', 'nobody', []); show('small', 'goblin counter', [g('counter')])
  show('small', '2 goblins', [g('carry'), g('counter')]); show('small', 'porter, goblin counter', [o('porter'), g('counter')])
  show('big', '2 goblins', [g('carry'), g('counter')]); show('big', 'porter, goblin counter', [o('porter'), g('counter')]); show('big', '2 goblins and a guardian', [g('carry'), g('counter'), o('guardian')])
  show('big', '2 carry goblins, 1 counter', [g('carry'), g('carry'), g('counter')]); show('big', '2 goblins and a porter', [g('carry'), g('counter'), o('porter')])
  show('big', '4 goblins and you', [g('carry'), g('counter'), g('craft'), g('carry')], true, true)
  show('big', '3 goblins, craft list', [g('carry'), g('counter'), g('carry')], true); show('big', '4 goblins, 1 crafting', [g('carry'), g('counter'), g('carry'), g('craft')], true); show('big', '3 goblins and a smith', [g('carry'), g('counter'), g('carry'), o('smith')], true)
}
