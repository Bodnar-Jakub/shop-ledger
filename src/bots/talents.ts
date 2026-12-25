/** What each talent adds to a day's profit: npx tsx src/bots/talents.ts <seed>. Average at least twenty seeds. */
import { rich, solo } from './solo'
import { byId } from '../sim/catalog'
import { TALENTS } from '../sim/goblins'
import { RECIPES } from '../sim/craft'
import { netByDay } from '../sim/reports'
import { applyShop, tickShop } from '../sim/shop'
import { dayOf } from '../sim/state'
const seed = +process.argv[2]
const { s: base } = solo(seed, 55, { haggles: true, slow: 5, hires: true, feeds: true, deals: true, hero: true, far: true })
const w0 = base.world!
base.gold = 60_000
for (const id of ['training', 'supplier1', 'workshop', 'tools', 'golems', 'plinth2', 'orderbook', 'overseer', 'beds', 'loft', 'rack', 'vault']) applyShop(base, { type: 'upgrade', id })
if (w0.hands) applyShop(base, { type: 'stow' })
w0.helpers = w0.helpers.filter(h => h.kind === 'goblin').slice(0, 4)
applyShop(base, { type: 'buildGolem', body: 'porter' }); applyShop(base, { type: 'buildGolem', body: 'smith' })
;(['carry', 'counter', 'craft', 'repair'] as const).forEach((job, i) => { const h = w0.helpers[i]; h.job = job; h.quirk = 'none'; h.load = 5; h.speed = 1.75; h.error = 0.03; h.soul.talents = []; h.soul.xp = { carry: 0, counter: 0, craft: 0, repair: 0 }; h.soul.xp[job] = 1300 })
for (const item of rich(base, w0.shelves.length * 6)) applyShop(base, { type: 'setRestock', item, target: byId(item).basePrice < 40 ? 10 : 5, maxPrice: byId(item).basePrice * 2 })
const crafts = RECIPES.filter(r => r.basePrice < 200).slice(0, 6)
for (const r of crafts) { applyShop(base, { type: 'setCraft', item: r.id, target: 6 }); for (const m of Object.keys(r.recipe!)) applyShop(base, { type: 'setRestock', item: m, target: 12, maxPrice: byId(m).basePrice * 2 }) }
applyShop(base, { type: 'setRestock', item: 'coal', target: 12, maxPrice: 50 })
const run = (id: string) => {
  const s = structuredClone(base)
  const t = TALENTS.find(x => x.pair.some(p => p.id === id))
  if (t) s.world!.helpers.find(h => h.job === t.job)!.soul.talents = [id]
  const from = dayOf(s.tick)
  while (dayOf(s.tick) < from + 14) { tickShop(s); if (s.gold < 5000) s.gold += 1e5 }
  return netByDay(s).filter(d => d.day > from && d.day < from + 14).reduce((a, d) => a + d.net, 0) / 13
}
const golems = w0.helpers.filter(h => h.kind === 'golem'), all = w0.helpers
const part = (job: string, ids: string[]) => {
  w0.helpers = job === 'repair' ? all.filter(h => h.job !== 'carry' || h.kind === 'golem') : all.filter(h => !golems.includes(h))
  if (job === 'craft') for (const r of RECIPES.filter(r => r.basePrice >= 60).slice(0, 14)) { applyShop(base, { type: 'setCraft', item: r.id, target: 12 }); for (const m of Object.keys(r.recipe!)) applyShop(base, { type: 'setRestock', item: m, target: 30, maxPrice: byId(m).basePrice * 2 }) }
  const none = run('')
  return Object.fromEntries([['none ' + job, none], ...ids.map(id => [id, run(id) - none])])
}
const out = {}
for (const job of ['carry', 'counter', 'craft', 'repair']) Object.assign(out, part(job, TALENTS.filter(t => t.job === job).flatMap(t => t.pair.map(p => p.id))))
console.log(JSON.stringify(out))
