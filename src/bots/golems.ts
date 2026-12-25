/** What each golem adds to a day's profit in the same late shop: npx tsx src/bots/golems.ts <from seed> <to seed> <day>. Average at least ten seeds. */
import { byId } from '../sim/catalog'
import { RECIPES } from '../sim/craft'
import { BODIES, type Body } from '../sim/helpers'
import { netByDay } from '../sim/reports'
import { applyShop, tickShop } from '../sim/shop'
import { DAY, dayOf } from '../sim/state'
import { rich, solo } from './solo'

const [from, to, day] = process.argv.slice(2).map(Number), DAYS = 14, sums: Record<string, number[]> = {}
for (let seed = from; seed < to; seed++) {
  const { s: base } = solo(seed, day, { haggles: true, slow: 5, hires: true, feeds: true, deals: true, hero: true, far: true }), w = base.world!
  if (base.campaign.mode === 'bankrupt') continue
  base.gold = 60_000
  for (const id of ['training', 'supplier1', 'workshop', 'tools', 'golems', 'orderbook', 'beds', 'loft', 'rack', 'vault', 'champion', 'standing']) applyShop(base, { type: 'upgrade', id })
  if (w.hands) applyShop(base, { type: 'stow' })
  // Helpers only, so that nothing hides what a golem adds: one crafts, one serves, the rest carry.
  applyShop(base, { type: 'setLeaveHaggles', on: false })
  w.helpers.forEach((h, i) => { h.job = i === 0 ? 'counter' : i === 1 ? 'craft' : 'carry' })
  applyShop(base, { type: 'setAutoSend', chance: 0.6 })
  for (const item of rich(base, w.shelves.length * 6)) applyShop(base, { type: 'setRestock', item, target: byId(item).basePrice < 40 ? 10 : 5, maxPrice: byId(item).basePrice * 2 })
  for (const r of RECIPES.filter(r => r.basePrice >= 20 && r.basePrice < 200).slice(0, 12)) { applyShop(base, { type: 'setCraft', item: r.id, target: 6 }); for (const m of Object.keys(r.recipe!)) applyShop(base, { type: 'setRestock', item: m, target: 14, maxPrice: byId(m).basePrice * 2 }) }
  applyShop(base, { type: 'setRestock', item: 'coal', target: 14, maxPrice: 50 })
  const run = (body?: Body) => {
    const s = structuredClone(base)
    if (body) applyShop(s, { type: 'buildGolem', body })
    const first = dayOf(s.tick)
    while (dayOf(s.tick) <= first + DAYS) { tickShop(s); if (s.gold < 5000) s.gold += 1e5 }
    const g = s.world!.helpers.find(h => h.body === body && h.kind === 'golem')
    if (body && g) (sums[`${body} by its own count`] ??= []).push((g.worth - g.spent) / ((s.tick - g.since) / DAY))
    return netByDay(s).filter(d => d.day > first && d.day <= first + DAYS).reduce((a, d) => a + d.net, 0) / DAYS
  }
  const none = run()
  ;(sums['no golem'] ??= []).push(none)
  for (const b of BODIES) (sums[b] ??= []).push(run(b) - none)
}
for (const [k, v] of Object.entries(sums)) console.log(k.padEnd(28), Math.round(v.reduce((a, b) => a + b, 0) / v.length), 'a day | middle', Math.round([...v].sort((a, b) => a - b)[v.length >> 1]))
