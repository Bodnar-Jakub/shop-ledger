/** What each golem adds to a day's profit in the same shop: npx tsx src/bots/golems.ts middle|late <from seed> <to seed>. Average at least thirty. */
import { byId } from '../sim/catalog'
import { RECIPES } from '../sim/craft'
import { BODIES, type Body } from '../sim/helpers'
import { netByDay } from '../sim/reports'
import { applyShop, tickShop } from '../sim/shop'
import { dayOf } from '../sim/state'
import type { GameState } from '../sim/types'
import { crew, g, o, type Plan } from './crew'
import { rich, solo } from './solo'

const [from, to] = process.argv.slice(3).map(Number), DAYS = 14, sums: Record<string, number[]> = {}
const note = (k: string, x: number) => (sums[k] ??= []).push(x)
/** A shop with two goblins and a craft list, as it stands after three weeks or so. */
function middle(seed: number): void {
  const base: Plan = [g('carry'), g('counter')], day = (plan: Plan) => crew(seed, 'big', plan, DAYS, true).perDay, none = day(base)
  note('no golem', none); note('one more goblin, carrying', day([...base, g('carry')]) - none); note('one more goblin, crafting', day([...base, g('craft')]) - none)
  for (const b of BODIES) note(b, day([...base, o(b)]) - none)
  note('porter, so a goblin crafts', day([g('craft'), g('counter'), o('porter')]) - none)
}
/** A late shop of the automated player with a full crew and two champions. */
function late(seed: number): void {
  const { s: base } = solo(seed, 45, { haggles: true, slow: 5, hires: true, feeds: true, deals: true, hero: true, far: true }), w = base.world!
  if (base.campaign.mode === 'bankrupt') return
  base.gold = 60_000; base.campaign.milestone = Math.max(3, base.campaign.milestone)
  for (const id of ['training', 'supplier1', 'supplier2', 'workshop', 'tools', 'golems', 'orderbook', 'beds', 'loft', 'rack', 'vault', 'champion', 'champion2', 'standing', 'shelf2', 'shelf3', 'shelf4']) applyShop(base, { type: 'upgrade', id })
  if (w.hands) applyShop(base, { type: 'stow' })
  applyShop(base, { type: 'setLeaveHaggles', on: false })
  while (w.helpers.length < 4 && w.candidates.length) applyShop(base, { type: 'hire', id: w.candidates[0].id })
  w.helpers.forEach((h, i) => { h.job = i === 0 ? 'counter' : i === 1 ? 'craft' : 'carry' })
  applyShop(base, { type: 'setAutoSend', chance: 0.6 })
  for (const item of rich(base, w.shelves.length * 6)) applyShop(base, { type: 'setRestock', item, target: byId(item).basePrice < 40 ? 10 : 5, maxPrice: byId(item).basePrice * 2 })
  for (const r of RECIPES.filter(r => r.basePrice >= 40).slice(0, 14)) { applyShop(base, { type: 'setCraft', item: r.id, target: 5 }); delete base.rules.restock[r.id]; for (const m of Object.keys(r.recipe!)) applyShop(base, { type: 'setRestock', item: m, target: 14, maxPrice: byId(m).basePrice * 2 }) }
  applyShop(base, { type: 'setRestock', item: 'coal', target: 14, maxPrice: 50 })
  const run = (luck: number, body?: Body) => {
    const s: GameState = structuredClone(base)
    if (body) applyShop(s, { type: 'buildGolem', body })
    s.rng = (s.rng + luck * 7919) >>> 0
    const first = dayOf(s.tick)
    while (dayOf(s.tick) <= first + DAYS) { tickShop(s); if (s.gold < 5000) s.gold += 1e5 }
    return netByDay(s).filter(d => d.day > first && d.day <= first + DAYS).reduce((a, d) => a + d.net, 0) / DAYS
  }
  for (let luck = 0; luck < 4; luck++) { const none = run(luck); note('no golem', none); for (const b of BODIES) note(b, run(luck, b) - none) }
}
for (let seed = from; seed < to; seed++) (process.argv[2] === 'late' ? late : middle)(seed)
for (const [k, v] of Object.entries(sums)) { const mean = v.reduce((a, b) => a + b, 0) / v.length; console.log(k.padEnd(28), Math.round(mean), 'a day, give or take', Math.round(Math.sqrt(v.reduce((a, x) => a + (x - mean) ** 2, 0) / v.length / Math.max(1, v.length - 1)))) }
